import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await getDb();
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

  const summary = (await db.get<{
    total_royalty_revenue: number;
    total_gross_revenue: number;
    total_artist_earnings: number;
    total_label_earnings: number;
    total_streams: number;
  }>(
    `SELECT
       COALESCE(SUM(rt.converted_idr_net), 0) AS total_royalty_revenue,
       COALESCE(SUM(rt.converted_idr_gross), 0) AS total_gross_revenue,
       COALESCE(SUM(ra.artist_earnings_idr), 0) AS total_artist_earnings,
       COALESCE(SUM(ra.label_earnings_idr), 0) AS total_label_earnings,
       COALESCE(SUM(rt.streams), 0) AS total_streams
     FROM royalty_transactions rt
     JOIN royalty_allocations ra ON ra.transaction_id = rt.id
     WHERE ${whereSql}`,
    params
  )) ?? {
    total_royalty_revenue: 0,
    total_gross_revenue: 0,
    total_artist_earnings: 0,
    total_label_earnings: 0,
    total_streams: 0,
  };

  const activeArtistsRow = (await db.get<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM artists WHERE status = 'active'"
  )) ?? { cnt: 0 };

  const pendingPayoutsRow = (await db.get<{ total: number; cnt: number }>(
    "SELECT COALESCE(SUM(amount_idr), 0) AS total, COUNT(*) AS cnt FROM payouts WHERE status IN ('Pending', 'Processing')"
  )) ?? { total: 0, cnt: 0 };

  const monthlySeries = await db.all(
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
     ORDER BY rt.reporting_period ASC`,
    params
  );

  const dailySeries = (
    await db.all(
      `SELECT
         rt.transaction_date AS date,
         COALESCE(SUM(rt.converted_idr_net), 0) AS revenue,
         COALESCE(SUM(rt.streams), 0) AS streams
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}
       GROUP BY rt.transaction_date
       ORDER BY rt.transaction_date DESC
       LIMIT 14`,
      params
    )
  ).reverse();

  const platformBreakdown = await db.all(
    `SELECT
       rt.platform,
       COALESCE(SUM(rt.converted_idr_net), 0) AS revenue,
       COALESCE(SUM(rt.streams), 0) AS streams
     FROM royalty_transactions rt
     JOIN royalty_allocations ra ON ra.transaction_id = rt.id
     WHERE ${whereSql}
     GROUP BY rt.platform
     ORDER BY revenue DESC`,
    params
  );

  const topArtists = await db.all(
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
     GROUP BY a.id, a.stage_name, a.name
     ORDER BY revenue DESC
     LIMIT 5`,
    params
  );

  const topTracks = await db.all(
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
     GROUP BY t.id, t.title, t.isrc, a.stage_name
     ORDER BY revenue DESC
     LIMIT 5`,
    params
  );

  const recentActivities = await db.all(
    `SELECT id, user_email, user_role, action, entity_type, entity_id, details_json, created_at
     FROM audit_logs
     ORDER BY id DESC
     LIMIT 8`
  );

  const filterOptions = {
    artists: await db.all(
      "SELECT id, stage_name FROM artists ORDER BY stage_name ASC"
    ),
    tracks: await db.all("SELECT id, title FROM tracks ORDER BY title ASC"),
    releases: await db.all("SELECT id, title FROM releases ORDER BY title ASC"),
    platforms: (
      await db.all<{ platform: string }>(
        "SELECT DISTINCT platform FROM royalty_transactions ORDER BY platform ASC"
      )
    ).map((r) => String(r.platform)),
    territories: (
      await db.all<{ territory: string }>(
        "SELECT DISTINCT territory FROM royalty_transactions ORDER BY territory ASC"
      )
    ).map((r) => String(r.territory)),
    periods: (
      await db.all<{ reporting_period: string }>(
        "SELECT DISTINCT reporting_period FROM royalty_transactions ORDER BY reporting_period ASC"
      )
    ).map((r) => String(r.reporting_period)),
  };

  return NextResponse.json({
    summary: {
      totalRoyaltyRevenue: Number(summary.total_royalty_revenue),
      totalGrossRevenue: Number(summary.total_gross_revenue),
      totalArtistEarnings: Number(summary.total_artist_earnings),
      totalLabelEarnings: Number(summary.total_label_earnings),
      totalStreams: Number(summary.total_streams),
      activeArtists: Number(activeArtistsRow.cnt),
      pendingPayoutsIdr: Number(pendingPayoutsRow.total),
      pendingPayoutsCount: Number(pendingPayoutsRow.cnt),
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
