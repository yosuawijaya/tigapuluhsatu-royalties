import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { resolveRoyaltySplit } from "@/lib/royalty-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();

  const releases = db
    .prepare(
      `SELECT r.*, a.stage_name AS primary_artist_name,
              (SELECT COUNT(*) FROM tracks t WHERE t.release_id = r.id) AS track_count,
              COALESCE((SELECT SUM(rt.streams) FROM royalty_transactions rt WHERE rt.release_id = r.id), 0) AS total_streams,
              COALESCE((SELECT SUM(rt.converted_idr_net) FROM royalty_transactions rt WHERE rt.release_id = r.id), 0) AS total_net_idr
       FROM releases r
       JOIN artists a ON a.id = r.primary_artist_id
       ORDER BY r.release_date DESC, r.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const enrichedReleases = releases.map((r) => ({
    ...r,
    effective_split: resolveRoyaltySplit(db, {
      artistId: Number(r.primary_artist_id),
      releaseId: Number(r.id),
    }),
  }));

  const tracks = db
    .prepare(
      `SELECT t.*, r.title AS release_title, r.upc, r.release_date,
              a.stage_name AS primary_artist_name,
              COALESCE((SELECT SUM(rt.streams) FROM royalty_transactions rt WHERE rt.track_id = t.id), 0) AS total_streams,
              COALESCE((SELECT SUM(rt.converted_idr_net) FROM royalty_transactions rt WHERE rt.track_id = t.id), 0) AS total_net_idr
       FROM tracks t
       JOIN releases r ON r.id = t.release_id
       JOIN artists a ON a.id = t.primary_artist_id
       ORDER BY total_net_idr DESC, t.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const enrichedTracks = tracks.map((t) => ({
    ...t,
    effective_split: resolveRoyaltySplit(db, {
      artistId: Number(t.primary_artist_id),
      releaseId: Number(t.release_id),
      trackId: Number(t.id),
    }),
  }));

  const artists = db
    .prepare("SELECT id, stage_name, name FROM artists ORDER BY stage_name ASC")
    .all();

  return NextResponse.json({
    releases: enrichedReleases,
    tracks: enrichedTracks,
    artists,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action ?? "");
    const db = getDb();

    if (action === "create_release") {
      const title = String(body.title ?? "").trim();
      const upc = String(body.upc ?? "").trim();
      const releaseType = String(body.release_type ?? "Single");
      const releaseDate = String(body.release_date ?? "").trim();
      const primaryArtistId = Number(body.primary_artist_id);
      if (!title || !upc || !releaseDate || !primaryArtistId) {
        return NextResponse.json(
          { error: "Title, UPC, release date, and primary artist are required" },
          { status: 400 }
        );
      }

      const res = db
        .prepare(
          `INSERT INTO releases (title, upc, release_type, release_date, primary_artist_id, status)
           VALUES (?, ?, ?, ?, ?, 'published')`
        )
        .run(title, upc, releaseType, releaseDate, primaryArtistId);
      const id = Number(res.lastInsertRowid);
      logAudit(db, user, "RELEASE_CREATED", "release", id, { title, upc });
      return NextResponse.json({ id }, { status: 201 });
    }

    if (action === "create_track") {
      const title = String(body.title ?? "").trim();
      const isrc = String(body.isrc ?? "").replace(/-/g, "").trim().toUpperCase();
      const releaseId = Number(body.release_id);
      const primaryArtistId = Number(body.primary_artist_id);
      const collaboratingArtists = String(body.collaborating_artists ?? "").trim();
      const genre = String(body.genre ?? "Electronic / Indie").trim();
      const durationSeconds = Number(body.duration_seconds ?? 180);

      if (!title || !isrc || !releaseId || !primaryArtistId) {
        return NextResponse.json(
          { error: "Title, ISRC, release, and primary artist are required" },
          { status: 400 }
        );
      }
      if (!/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)) {
        return NextResponse.json(
          { error: "ISRC must match standard 12-character format (e.g. IDTP12600008)" },
          { status: 400 }
        );
      }

      const res = db
        .prepare(
          `INSERT INTO tracks (release_id, title, isrc, primary_artist_id, collaborating_artists, duration_seconds, genre, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`
        )
        .run(
          releaseId,
          title,
          isrc,
          primaryArtistId,
          collaboratingArtists,
          durationSeconds,
          genre
        );
      const id = Number(res.lastInsertRowid);
      logAudit(db, user, "TRACK_CREATED", "track", id, { title, isrc });
      return NextResponse.json({ id }, { status: 201 });
    }

    if (action === "set_split") {
      const scopeType = String(body.scope_type ?? "");
      const artistId = Number(body.artist_id);
      const releaseId = body.release_id ? Number(body.release_id) : null;
      const trackId = body.track_id ? Number(body.track_id) : null;
      const artistPct = Number(body.artist_percentage);
      const labelPct = Number(body.label_percentage);
      const effectiveDate =
        String(body.effective_date ?? "").trim() ||
        new Date().toISOString().slice(0, 10);

      if (!["track", "release"].includes(scopeType) || !artistId) {
        return NextResponse.json({ error: "Invalid split scope" }, { status: 400 });
      }
      if (Math.abs(artistPct + labelPct - 100) > 0.01) {
        return NextResponse.json(
          { error: "Percentages must sum to 100%" },
          { status: 400 }
        );
      }

      db.exec("BEGIN IMMEDIATE;");
      try {
        if (scopeType === "track" && trackId) {
          db.prepare(
            "UPDATE royalty_splits SET status = 'archived' WHERE scope_type = 'track' AND track_id = ? AND status = 'active'"
          ).run(trackId);
        } else if (scopeType === "release" && releaseId) {
          db.prepare(
            "UPDATE royalty_splits SET status = 'archived' WHERE scope_type = 'release' AND release_id = ? AND status = 'active'"
          ).run(releaseId);
        }

        const res = db
          .prepare(
            `INSERT INTO royalty_splits (scope_type, artist_id, release_id, track_id, artist_percentage, label_percentage, effective_date, status, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
          )
          .run(
            scopeType,
            artistId,
            releaseId,
            trackId,
            artistPct,
            labelPct,
            effectiveDate,
            user.id
          );

        logAudit(db, user, "CATALOG_SPLIT_UPDATED", "royalty_split", Number(res.lastInsertRowid), {
          scope_type: scopeType,
          release_id: releaseId,
          track_id: trackId,
          artist_percentage: artistPct,
          label_percentage: labelPct,
        });
        db.exec("COMMIT;");
        return NextResponse.json({ ok: true });
      } catch (e) {
        db.exec("ROLLBACK;");
        throw e;
      }
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Catalog update failed" },
      { status: 400 }
    );
  }
}
