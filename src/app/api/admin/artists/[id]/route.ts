import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getArtistBalance, resolveRoyaltySplit } from "@/lib/royalty-engine";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const artistId = Number(id);
  const db = getDb();

  const artist = db
    .prepare("SELECT * FROM artists WHERE id = ?")
    .get(artistId);
  if (!artist) {
    return NextResponse.json({ error: "Artist not found" }, { status: 404 });
  }

  const profile = db
    .prepare("SELECT * FROM artist_profiles WHERE artist_id = ?")
    .get(artistId);
  const account = db
    .prepare(
      "SELECT id, name, email, role, is_active, created_at FROM users WHERE artist_id = ? AND role = 'artist'"
    )
    .get(artistId);

  const balance = getArtistBalance(db, artistId);
  const activeSplit = resolveRoyaltySplit(db, { artistId });

  const agreements = db
    .prepare(
      "SELECT * FROM artist_agreements WHERE artist_id = ? ORDER BY effective_date DESC, id DESC"
    )
    .all(artistId);

  const splits = db
    .prepare(
      `SELECT rs.*, t.title AS track_title, r.title AS release_title
       FROM royalty_splits rs
       LEFT JOIN tracks t ON t.id = rs.track_id
       LEFT JOIN releases r ON r.id = rs.release_id
       WHERE rs.artist_id = ?
       ORDER BY rs.effective_date DESC, rs.id DESC`
    )
    .all(artistId);

  const tracks = db
    .prepare(
      `SELECT t.*, r.title AS release_title, r.upc,
              COALESCE(SUM(rt.streams), 0) AS total_streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS total_net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
       FROM tracks t
       JOIN releases r ON r.id = t.release_id
       LEFT JOIN royalty_transactions rt ON rt.track_id = t.id
       LEFT JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE t.primary_artist_id = ?
       GROUP BY t.id
       ORDER BY total_net_idr DESC`
    )
    .all(artistId);

  const payouts = db
    .prepare("SELECT * FROM payouts WHERE artist_id = ? ORDER BY id DESC")
    .all(artistId);

  const monthlyEarnings = db
    .prepare(
      `SELECT rt.reporting_period AS period,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE rt.artist_id = ?
       GROUP BY rt.reporting_period
       ORDER BY rt.reporting_period ASC`
    )
    .all(artistId);

  return NextResponse.json({
    artist,
    profile,
    account,
    balance,
    activeSplit,
    agreements,
    splits,
    tracks,
    payouts,
    monthlyEarnings,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const artistId = Number(id);
  const db = getDb();

  const existing = db.prepare("SELECT * FROM artists WHERE id = ?").get(artistId);
  if (!existing) {
    return NextResponse.json({ error: "Artist not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const action = String(body.action ?? "update_profile");

    if (action === "update_split") {
      const artistPct = Number(body.artist_percentage);
      const labelPct = Number(body.label_percentage);
      const effectiveDate =
        String(body.effective_date ?? "").trim() ||
        new Date().toISOString().slice(0, 10);
      const title =
        String(body.title ?? "").trim() ||
        `Royalty Agreement ${artistPct}/${labelPct}`;
      const notes = String(body.notes ?? "").trim();

      if (
        !Number.isFinite(artistPct) ||
        !Number.isFinite(labelPct) ||
        Math.abs(artistPct + labelPct - 100) > 0.01
      ) {
        return NextResponse.json(
          { error: "Artist and label percentages must sum to 100%" },
          { status: 400 }
        );
      }

      db.exec("BEGIN IMMEDIATE;");
      try {
        // Keep historical royalty_allocations immutable when superseding artist splits.
        db.prepare(
          "UPDATE artist_agreements SET status = 'superseded' WHERE artist_id = ? AND status = 'active'"
        ).run(artistId);
        db.prepare(
          "UPDATE royalty_splits SET status = 'archived' WHERE artist_id = ? AND scope_type = 'artist' AND status = 'active'"
        ).run(artistId);

        const agrRes = db
          .prepare(
            `INSERT INTO artist_agreements (artist_id, title, artist_percentage, label_percentage, effective_date, status, notes, created_by)
             VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
          )
          .run(
            artistId,
            title,
            artistPct,
            labelPct,
            effectiveDate,
            notes,
            user.id
          );

        const splitRes = db
          .prepare(
            `INSERT INTO royalty_splits (scope_type, artist_id, artist_percentage, label_percentage, effective_date, status, agreement_id, created_by)
             VALUES ('artist', ?, ?, ?, ?, 'active', ?, ?)`
          )
          .run(
            artistId,
            artistPct,
            labelPct,
            effectiveDate,
            Number(agrRes.lastInsertRowid),
            user.id
          );

        logAudit(db, user, "SPLIT_UPDATED", "artist", artistId, {
          split_id: Number(splitRes.lastInsertRowid),
          artist_percentage: artistPct,
          label_percentage: labelPct,
          effective_date: effectiveDate,
        });

        db.exec("COMMIT;");
        return NextResponse.json({ ok: true });
      } catch (e) {
        db.exec("ROLLBACK;");
        throw e;
      }
    }

    if (action === "toggle_account") {
      const acc = db
        .prepare("SELECT id, is_active FROM users WHERE artist_id = ? AND role = 'artist'")
        .get(artistId) as { id: number; is_active: number } | undefined;

      if (!acc) {
        const artistRow = existing as { stage_name: string; email: string };
        const hash = bcrypt.hashSync(String(body.password ?? "Artist31#2026"), 10);
        const res = db
          .prepare(
            `INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
             VALUES (?, ?, ?, 'artist', ?, 1)`
          )
          .run(artistRow.stage_name, artistRow.email, hash, artistId);
        logAudit(db, user, "ARTIST_ACCOUNT_CREATED", "user", Number(res.lastInsertRowid), {
          artist_id: artistId,
        });
        return NextResponse.json({ ok: true });
      }

      const nextActive = acc.is_active ? 0 : 1;
      db.prepare("UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?").run(
        nextActive,
        acc.id
      );
      logAudit(db, user, "ARTIST_ACCOUNT_TOGGLED", "user", acc.id, {
        is_active: Boolean(nextActive),
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "reset_password") {
      const newPassword = String(body.password ?? "");
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "Password must be at least 6 characters" },
          { status: 400 }
        );
      }
      const hash = bcrypt.hashSync(newPassword, 10);
      db.prepare(
        "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE artist_id = ? AND role = 'artist'"
      ).run(hash, artistId);
      logAudit(db, user, "ARTIST_PASSWORD_RESET", "artist", artistId, {});
      return NextResponse.json({ ok: true });
    }

    db.prepare(
      `UPDATE artists
       SET name = ?, stage_name = ?, status = ?, bio = ?, country = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(body.name ?? (existing as { name: string }).name),
      String(body.stage_name ?? (existing as { stage_name: string }).stage_name),
      String(body.status ?? (existing as { status: string }).status),
      String(body.bio ?? (existing as { bio: string }).bio),
      String(body.country ?? (existing as { country: string }).country),
      artistId
    );

    db.prepare(
      `UPDATE artist_profiles
       SET legal_name = ?, phone = ?, bank_name = ?, bank_account_number = ?, bank_account_holder = ?, tax_id = ?, updated_at = datetime('now')
       WHERE artist_id = ?`
    ).run(
      String(body.legal_name ?? ""),
      String(body.phone ?? ""),
      String(body.bank_name ?? ""),
      String(body.bank_account_number ?? ""),
      String(body.bank_account_holder ?? ""),
      String(body.tax_id ?? ""),
      artistId
    );

    logAudit(db, user, "ARTIST_UPDATED", "artist", artistId, {
      stage_name: body.stage_name,
      status: body.status,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update artist" },
      { status: 400 }
    );
  }
}
