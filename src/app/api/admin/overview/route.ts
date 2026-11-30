import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") || "";
  const to = searchParams.get("to") || "";
  const artistId = searchParams.get("artistId") || "";
  const platform = searchParams.get("platform") || "";
  const territory = searchParams.get("territory") || "";
  const trackId = searchParams.get("trackId") || "";
  const releaseId = searchParams.get("releaseId") || "";

  const conditions: string[] = ["1=1"];
  const params: (string | number)[] = [];

  if (from) {
    conditions.push("rt.reporting_period >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("rt.reporting_period <= ?");
    params.push(to);
  }
  if (artistId) {
    conditions.push("rt.artist_id = ?");
    params.push(Number(artistId));
  }
  if (platform) {
    conditions.push("rt.platform = ?");
    params.push(platform);
  }
  if (territory) {
    conditions.push("rt.territory = ?");
    params.push(territory);
  }
  if (trackId) {
    conditions.push("rt.track_id = ?");
    params.push(Number(trackId));
  }
  if (releaseId) {
    conditions.push("rt.release_id = ?");
    params.push(Number(releaseId));
  }

  const whereSql = conditions.join(" AND ");

  const summary = db
    .prepare(
      `SELECT
         COALESCE(SUM(rt.converted_idr_net), 0) AS total_royalty_revenue,
         COALESCE(SUM(rt.converted_idr_gross), 0) AS total_gross_revenue,
         COALESCE(SUM(ra.artist_earnings_idr), 0) AS total_artist_earnings,
         COALESCE(SUM(ra.label_earnings_idr), 0) AS total_label_earnings,
         COALESCE(SUM(rt.streams), 0) AS total_streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}`
    )
    .get(...params) as {
    total_royalty_revenue: number;
    total_gross_revenue: number;
    total_artist_earnings: number;
    total_label_earnings: number;
    total_streams: number;
  };

  const activeArtistsRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM artists WHERE status = 'active'")
    .get() as { cnt: number };

  const pendingPayoutsRow = db
    .prepare(
      "SELECT COALESCE(SUM(amount_idr), 0) AS total, COUNT(*) AS cnt FROM payouts WHERE status IN ('Pending', 'Processing')"
    )
    .get() as { total: number; cnt: number };

  const monthlySeries = db
    .prepare(
      `SELECT
         rt.reporting_period AS period,
         COALESCE(SUM(rt.converted_idr_net), 0) AS revenue,
         COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings,
         COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings,
         COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}
       GROUP BY rt.reporting_period
       ORDER BY rt.reporting_period ASC`
    )
    .all(...params);

  const dailySeries = db
    .prepare(
      `SELECT
         rt.transaction_date AS date,
         COALESCE(SUM(rt.converted_idr_net), 0) AS revenue,
         COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}
       GROUP BY rt.transaction_date
       ORDER BY rt.transaction_date DESC
       LIMIT 14`
    )
    .all(...params)
    .reverse();

  const platformBreakdown = db
    .prepare(
      `SELECT
         rt.platform,
         COALESCE(SUM(rt.converted_idr_net), 0) AS revenue,
         COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}
       GROUP BY rt.platform
       ORDER BY revenue DESC`
    )
    .all(...params);

  const topArtists = db
    .prepare(
      `SELECT
         a.id,
         a.stage_name,
         a.name,
         COALESCE(SUM(rt.converted_idr_net), 0) AS revenue,
         COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings,
         COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       JOIN artists a ON a.id = rt.artist_id
       WHERE ${whereSql}
       GROUP BY a.id
       ORDER BY revenue DESC
       LIMIT 5`
    )
    .all(...params);

  const topTracks = db
    .prepare(
      `SELECT
         t.id,
         t.title,
         t.isrc,
         a.stage_name AS artist_name,
         COALESCE(SUM(rt.converted_idr_net), 0) AS revenue,
         COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       JOIN tracks t ON t.id = rt.track_id
       JOIN artists a ON a.id = rt.artist_id
       WHERE ${whereSql}
       GROUP BY t.id
       ORDER BY revenue DESC
       LIMIT 5`
    )
    .all(...params);

  const recentActivities = db
    .prepare(
      `SELECT id, user_email, user_role, action, entity_type, entity_id, details_json, created_at
       FROM audit_logs
       ORDER BY id DESC
       LIMIT 8`
    )
    .all();

  const filterOptions = {
    artists: db.prepare("SELECT id, stage_name FROM artists ORDER BY stage_name ASC").all(),
    tracks: db.prepare("SELECT id, title FROM tracks ORDER BY title ASC").all(),
    releases: db.prepare("SELECT id, title FROM releases ORDER BY title ASC").all(),
    platforms: db
      .prepare("SELECT DISTINCT platform FROM royalty_transactions ORDER BY platform ASC")
      .all()
      .map((r) => String(r.platform)),
    territories: db
      .prepare("SELECT DISTINCT territory FROM royalty_transactions ORDER BY territory ASC")
      .all()
      .map((r) => String(r.territory)),
    periods: db
      .prepare("SELECT DISTINCT reporting_period FROM royalty_transactions ORDER BY reporting_period ASC")
      .all()
      .map((r) => String(r.reporting_period)),
  };

  return NextResponse.json({
    summary: {
      totalRoyaltyRevenue: Number(summary.total_royalty_revenue),
      totalGrossRevenue: Number(summary.total_gross_revenue),
      totalArtistEarnings: Number(summary.total_artist_earnings),
      totalLabelEarnings: Number(summary.total_label_earnings),
      totalStreams: Number(summary.total_streams),
      activeArtists: activeArtistsRow.cnt,
      pendingPayoutsIdr: Number(pendingPayoutsRow.total),
      pendingPayoutsCount: pendingPayoutsRow.cnt,
    },
    monthlySeries,
    dailySeries,
    platformBreakdown,
    topArtists,
    topTracks,
    recentActivities,
    filterOptions,
  });
}
