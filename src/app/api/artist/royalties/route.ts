import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { resolveRoyaltySplit } from "@/lib/royalty-engine";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "artist" || !user.artist_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const artistId = user.artist_id;
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") || "";

  const conditions = ["rt.artist_id = ?"];
  const params: (string | number)[] = [artistId];
  if (period) {
    conditions.push("rt.reporting_period = ?");
    params.push(period);
  }
  const whereSql = conditions.join(" AND ");

  const monthlyStatements = db
    .prepare(
      `SELECT rt.reporting_period AS period,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS total_net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
              COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE rt.artist_id = ?
       GROUP BY rt.reporting_period
       ORDER BY rt.reporting_period DESC`
    )
    .all(artistId);

  const platformBreakdown = db
    .prepare(
      `SELECT rt.platform,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}
       GROUP BY rt.platform
       ORDER BY artist_earnings_idr DESC`
    )
    .all(...params);

  const transactions = db
    .prepare(
      `SELECT rt.id, rt.reporting_period, rt.platform, rt.territory, rt.streams,
              rt.original_currency, rt.original_net, rt.exchange_rate, rt.converted_idr_net,
              t.title AS track_title, t.isrc,
              ra.split_scope, ra.artist_percentage, ra.label_percentage, ra.artist_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       JOIN tracks t ON t.id = rt.track_id
       WHERE ${whereSql}
       ORDER BY rt.reporting_period DESC, rt.id DESC
       LIMIT 100`
    )
    .all(...params);

  const agreements = db
    .prepare(
      `SELECT id, title, artist_percentage, label_percentage, effective_date, status, notes
       FROM artist_agreements
       WHERE artist_id = ?
       ORDER BY effective_date DESC, id DESC`
    )
    .all(artistId);

  const defaultSplit = resolveRoyaltySplit(db, { artistId });

  return NextResponse.json({
    monthlyStatements,
    platformBreakdown,
    transactions,
    agreements,
    defaultSplit,
  });
}
