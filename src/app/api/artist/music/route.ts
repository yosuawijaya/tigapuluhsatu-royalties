import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { resolveRoyaltySplit } from "@/lib/royalty-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "artist" || !user.artist_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const artistId = user.artist_id;
  const db = await getDb();

  const tracks = await db.all<Record<string, unknown>>(
    `SELECT t.id, t.title, t.isrc, t.collaborating_artists, t.duration_seconds, t.genre,
            t.release_id, r.title AS release_title, r.upc, r.release_type, r.release_date,
            COALESCE(SUM(rt.streams), 0) AS streams,
            COALESCE(SUM(rt.converted_idr_net), 0) AS net_royalty_idr,
            COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
     FROM tracks t
     JOIN releases r ON r.id = t.release_id
     LEFT JOIN royalty_transactions rt ON rt.track_id = t.id AND rt.artist_id = ?
     LEFT JOIN royalty_allocations ra ON ra.transaction_id = rt.id
     WHERE t.primary_artist_id = ?
     GROUP BY t.id, t.title, t.isrc, t.collaborating_artists, t.duration_seconds, t.genre,
              t.release_id, r.title, r.upc, r.release_type, r.release_date
     ORDER BY artist_earnings_idr DESC`,
    [artistId, artistId]
  );

  const enrichedTracks = await Promise.all(
    tracks.map(async (t) => ({
      ...t,
      split: await resolveRoyaltySplit(db, {
        artistId,
        releaseId: Number(t.release_id),
        trackId: Number(t.id),
      }),
    }))
  );

  return NextResponse.json({ tracks: enrichedTracks });
}
