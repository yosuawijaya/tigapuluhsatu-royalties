import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getArtistBalance, resolveRoyaltySplit } from "@/lib/royalty-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const artists = db
    .prepare(
      `SELECT a.*, u.id AS user_id, u.is_active AS account_active,
              (SELECT COUNT(*) FROM tracks t WHERE t.primary_artist_id = a.id) AS track_count,
              (SELECT COUNT(*) FROM releases r WHERE r.primary_artist_id = a.id) AS release_count,
              (SELECT COALESCE(SUM(rt.streams), 0) FROM royalty_transactions rt WHERE rt.artist_id = a.id) AS total_streams
       FROM artists a
       LEFT JOIN users u ON u.artist_id = a.id AND u.role = 'artist'
       ORDER BY a.stage_name ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const enriched = artists.map((a) => {
    const id = Number(a.id);
    const balance = getArtistBalance(db, id);
    const split = resolveRoyaltySplit(db, { artistId: id });
    return {
      ...a,
      balance,
      split,
    };
  });

  return NextResponse.json({ artists: enriched });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const stageName = String(body.stage_name ?? "").trim() || name;
    const email = String(body.email ?? "").trim().toLowerCase();
    const country = String(body.country ?? "Indonesia").trim();
    const bio = String(body.bio ?? "").trim();
    const artistPct = Number(body.artist_percentage ?? 90);
    const labelPct = Number(body.label_percentage ?? 10);
    const agreementTitle =
      String(body.agreement_title ?? "").trim() ||
      `Standard Split Agreement ${artistPct}/${labelPct}`;
    const effectiveDate =
      String(body.effective_date ?? "").trim() ||
      new Date().toISOString().slice(0, 10);
    const createPortalAccount = body.create_portal_account !== false;
    const portalPassword = String(body.portal_password ?? "Artist31#2026");

    if (!name || !email) {
      return NextResponse.json(
        { error: "Artist legal name and email are required" },
        { status: 400 }
      );
    }
    if (Math.abs(artistPct + labelPct - 100) > 0.01 || artistPct < 0 || labelPct < 0) {
      return NextResponse.json(
        { error: "Artist percentage and Label percentage must sum to 100%" },
        { status: 400 }
      );
    }

    const db = getDb();
    db.exec("BEGIN IMMEDIATE;");
    try {
      const res = db
        .prepare(
          `INSERT INTO artists (name, stage_name, email, status, bio, country)
           VALUES (?, ?, ?, 'active', ?, ?)`
        )
        .run(name, stageName, email, bio, country);
      const artistId = Number(res.lastInsertRowid);

      db.prepare(
        `INSERT INTO artist_profiles (artist_id, legal_name, bank_name, bank_account_number, bank_account_holder)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        artistId,
        name,
        String(body.bank_name ?? ""),
        String(body.bank_account_number ?? ""),
        String(body.bank_account_holder ?? name)
      );

      const agrRes = db
        .prepare(
          `INSERT INTO artist_agreements (artist_id, title, artist_percentage, label_percentage, effective_date, status, notes, created_by)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
        )
        .run(
          artistId,
          agreementTitle,
          artistPct,
          labelPct,
          effectiveDate,
          "Created via artist onboarding",
          user.id
        );

      db.prepare(
        `INSERT INTO royalty_splits (scope_type, artist_id, artist_percentage, label_percentage, effective_date, status, agreement_id, created_by)
         VALUES ('artist', ?, ?, ?, ?, 'active', ?, ?)`
      ).run(
        artistId,
        artistPct,
        labelPct,
        effectiveDate,
        Number(agrRes.lastInsertRowid),
        user.id
      );

      if (createPortalAccount) {
        const hash = bcrypt.hashSync(portalPassword, 10);
        db.prepare(
          `INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
           VALUES (?, ?, ?, 'artist', ?, 1)`
        ).run(stageName, email, hash, artistId);
      }

      logAudit(db, user, "ARTIST_CREATED", "artist", artistId, {
        stage_name: stageName,
        email,
        split: `${artistPct}/${labelPct}`,
      });

      db.exec("COMMIT;");
      return NextResponse.json({ id: artistId }, { status: 201 });
    } catch (innerErr) {
      db.exec("ROLLBACK;");
      throw innerErr;
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create artist" },
      { status: 400 }
    );
  }
}
