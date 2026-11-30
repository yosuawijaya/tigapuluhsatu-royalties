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

  const db = await getDb();
  const artists = await db.all<Record<string, unknown>>(
    `SELECT a.*, u.id AS user_id, u.is_active AS account_active,
            (SELECT COUNT(*) FROM tracks t WHERE t.primary_artist_id = a.id) AS track_count,
            (SELECT COUNT(*) FROM releases r WHERE r.primary_artist_id = a.id) AS release_count,
            (SELECT COALESCE(SUM(rt.streams), 0) FROM royalty_transactions rt WHERE rt.artist_id = a.id) AS total_streams
     FROM artists a
     LEFT JOIN users u ON u.artist_id = a.id AND u.role = 'artist'
     ORDER BY a.stage_name ASC`
  );

  const enriched = await Promise.all(
    artists.map(async (a) => {
      const id = Number(a.id);
      const [balance, split] = await Promise.all([
        getArtistBalance(db, id),
        resolveRoyaltySplit(db, { artistId: id }),
      ]);
      return { ...a, balance, split };
    })
  );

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
    if (
      Math.abs(artistPct + labelPct - 100) > 0.01 ||
      artistPct < 0 ||
      labelPct < 0
    ) {
      return NextResponse.json(
        { error: "Artist percentage and Label percentage must sum to 100%" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const artistId = await db.transaction(async (tx) => {
      const res = await tx.run(
        `INSERT INTO artists (name, stage_name, email, status, bio, country)
         VALUES (?, ?, ?, 'active', ?, ?)`,
        [name, stageName, email, bio, country]
      );
      const id = res.lastInsertRowid;

      await tx.run(
        `INSERT INTO artist_profiles (artist_id, legal_name, bank_name, bank_account_number, bank_account_holder)
         VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          name,
          String(body.bank_name ?? ""),
          String(body.bank_account_number ?? ""),
          String(body.bank_account_holder ?? name),
        ]
      );

      const agrRes = await tx.run(
        `INSERT INTO artist_agreements (artist_id, title, artist_percentage, label_percentage, effective_date, status, notes, created_by)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
        [
          id,
          agreementTitle,
          artistPct,
          labelPct,
          effectiveDate,
          "Created via artist onboarding",
          user.id,
        ]
      );

      await tx.run(
        `INSERT INTO royalty_splits (scope_type, artist_id, artist_percentage, label_percentage, effective_date, status, agreement_id, created_by)
         VALUES ('artist', ?, ?, ?, ?, 'active', ?, ?)`,
        [id, artistPct, labelPct, effectiveDate, agrRes.lastInsertRowid, user.id]
      );

      if (createPortalAccount) {
        const hash = bcrypt.hashSync(portalPassword, 10);
        await tx.run(
          `INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
           VALUES (?, ?, ?, 'artist', ?, 1)`,
          [stageName, email, hash, id]
        );
      }

      await logAudit(tx, user, "ARTIST_CREATED", "artist", id, {
        stage_name: stageName,
        email,
        split: `${artistPct}/${labelPct}`,
      });

      return id;
    });

    return NextResponse.json({ id: artistId }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create artist" },
      { status: 400 }
    );
  }
}
