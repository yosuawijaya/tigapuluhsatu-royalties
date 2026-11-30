import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getArtistBalance, resolveRoyaltySplit } from "@/lib/royalty-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "artist" || !user.artist_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const artistId = user.artist_id;
  const db = await getDb();

  const [
    artist,
    balance,
    split,
    streamsRow,
    monthlyRevenue,
    dailySeries,
    platformBreakdown,
    topTracks,
    latestStatement,
  ] = await Promise.all([
    db.get("SELECT id, name, stage_name, email, country FROM artists WHERE id = ?", [
      artistId,
    ]),
    getArtistBalance(db, artistId),
    resolveRoyaltySplit(db, { artistId }),
    db.get<{ total_streams: number }>(
      "SELECT COALESCE(SUM(streams), 0) AS total_streams FROM royalty_transactions WHERE artist_id = ?",
      [artistId]
    ),
    db.all(
      `SELECT rt.reporting_period AS period,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS gross_net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE rt.artist_id = ?
       GROUP BY rt.reporting_period
       ORDER BY rt.reporting_period ASC`,
      [artistId]
    ),
    db.all(
      `SELECT rt.transaction_date AS date,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS revenue,
              COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE rt.artist_id = ?
       GROUP BY rt.transaction_date
       ORDER BY rt.transaction_date ASC`,
      [artistId]
    ),
    db.all(
      `SELECT rt.platform,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS revenue,
              COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE rt.artist_id = ?
       GROUP BY rt.platform
       ORDER BY revenue DESC`,
      [artistId]
    ),
    db.all(
      `SELECT t.id, t.title, t.isrc, r.title AS release_title, r.release_date,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS revenue
       FROM tracks t
       JOIN releases r ON r.id = t.release_id
       LEFT JOIN royalty_transactions rt ON rt.track_id = t.id AND rt.artist_id = ?
       LEFT JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE t.primary_artist_id = ?
       GROUP BY t.id, t.title, t.isrc, r.title, r.release_date
       ORDER BY revenue DESC`,
      [artistId, artistId]
    ),
    db.get(
      `SELECT rt.reporting_period AS period,
              COUNT(rt.id) AS entries,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS total_net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE rt.artist_id = ?
       GROUP BY rt.reporting_period
       ORDER BY rt.reporting_period DESC
       LIMIT 1`,
      [artistId]
    ),
  ]);

  return NextResponse.json({
    artist,
    balance,
    split,
    totalStreams: Number(streamsRow?.total_streams ?? 0),
    monthlyRevenue,
    dailySeries,
    platformBreakdown,
    topTracks,
    latestStatement: latestStatement ?? null,
  });
}
