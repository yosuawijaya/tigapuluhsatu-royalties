import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { calculateSplitAmounts, resolveRoyaltySplit } from "@/lib/royalty-engine";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await getDb();
  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") || "";
  const artistId = searchParams.get("artistId") || "";
  const platform = searchParams.get("platform") || "";

  const conditions = ["1=1"];
  const params: (string | number)[] = [];
  if (period) {
    conditions.push("rt.reporting_period = ?");
    params.push(period);
  }
  if (artistId) {
    conditions.push("rt.artist_id = ?");
    params.push(Number(artistId));
  }
  if (platform) {
    conditions.push("rt.platform = ?");
    params.push(platform);
  }
  const whereSql = conditions.join(" AND ");

  const [
    monthlyStatements,
    platformBreakdown,
    trackBreakdown,
    artistBreakdown,
    ledgerTransactions,
    adjustments,
    importHistory,
    artists,
    tracks,
  ] = await Promise.all([
    db.all(
      `SELECT rt.reporting_period AS period,
              COUNT(rt.id) AS transaction_count,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_gross), 0) AS gross_idr,
              COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
              COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}
       GROUP BY rt.reporting_period
       ORDER BY rt.reporting_period DESC`,
      params
    ),
    db.all(
      `SELECT rt.platform,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
              COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       WHERE ${whereSql}
       GROUP BY rt.platform
       ORDER BY net_idr DESC`,
      params
    ),
    db.all(
      `SELECT t.id, t.title, t.isrc, a.stage_name AS artist_name,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
              COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       JOIN tracks t ON t.id = rt.track_id
       JOIN artists a ON a.id = rt.artist_id
       WHERE ${whereSql}
       GROUP BY t.id, t.title, t.isrc, a.stage_name
       ORDER BY net_idr DESC`,
      params
    ),
    db.all(
      `SELECT a.id, a.stage_name, a.name,
              COALESCE(SUM(rt.streams), 0) AS streams,
              COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
              COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
              COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       JOIN artists a ON a.id = rt.artist_id
       WHERE ${whereSql}
       GROUP BY a.id, a.stage_name, a.name
       ORDER BY net_idr DESC`,
      params
    ),
    db.all(
      `SELECT rt.id, rt.reporting_period, rt.platform, rt.territory, rt.streams,
              rt.original_currency, rt.original_net, rt.exchange_rate, rt.conversion_date,
              rt.converted_idr_net, rt.batch_id,
              a.stage_name AS artist_name, t.title AS track_title, t.isrc,
              ra.split_scope, ra.artist_percentage, ra.label_percentage,
              ra.artist_earnings_idr, ra.label_earnings_idr
       FROM royalty_transactions rt
       JOIN royalty_allocations ra ON ra.transaction_id = rt.id
       JOIN artists a ON a.id = rt.artist_id
       JOIN tracks t ON t.id = rt.track_id
       WHERE ${whereSql}
       ORDER BY rt.id DESC
       LIMIT 150`,
      params
    ),
    db.all(
      `SELECT radj.*, a.stage_name AS artist_name, t.title AS track_title
       FROM royalty_adjustments radj
       JOIN artists a ON a.id = radj.artist_id
       LEFT JOIN tracks t ON t.id = radj.track_id
       ORDER BY radj.id DESC`
    ),
    db.all(
      `SELECT ib.*, d.name AS distributor_name
       FROM import_batches ib
       JOIN distributors d ON d.id = ib.distributor_id
       ORDER BY ib.id DESC
       LIMIT 30`
    ),
    db.all("SELECT id, stage_name FROM artists ORDER BY stage_name ASC"),
    db.all("SELECT id, title, primary_artist_id FROM tracks ORDER BY title ASC"),
  ]);

  return NextResponse.json({
    monthlyStatements,
    platformBreakdown,
    trackBreakdown,
    artistBreakdown,
    ledgerTransactions,
    adjustments,
    importHistory,
    artists,
    tracks,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const artistId = Number(body.artist_id);
    const trackId = body.track_id ? Number(body.track_id) : null;
    const reportingPeriod = String(body.reporting_period ?? "").trim();
    const adjustmentType = String(body.adjustment_type ?? "credit") as
      | "credit"
      | "debit"
      | "reversal";
    const rawAmountIdr = Math.abs(Number(body.amount_idr ?? 0));
    const reason = String(body.reason ?? "").trim();

    if (!artistId || !reportingPeriod || !rawAmountIdr || !reason) {
      return NextResponse.json(
        { error: "Artist, reporting period, amount, and reason are required" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const split = await resolveRoyaltySplit(db, { artistId, trackId });
    const signedAmount =
      adjustmentType === "credit" ? rawAmountIdr : -rawAmountIdr;
    const { artistEarningsIdr, labelEarningsIdr } = calculateSplitAmounts(
      Math.abs(signedAmount),
      split.artistPercentage,
      split.labelPercentage
    );
    const sign = adjustmentType === "credit" ? 1 : -1;

    const res = await db.run(
      `INSERT INTO royalty_adjustments (
         artist_id, track_id, reporting_period, adjustment_type,
         amount_idr, artist_earnings_idr, label_earnings_idr, reason, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        artistId,
        trackId,
        reportingPeriod,
        adjustmentType,
        signedAmount,
        sign * artistEarningsIdr,
        sign * labelEarningsIdr,
        reason,
        user.id,
      ]
    );

    await logAudit(
      db,
      user,
      "ROYALTY_ADJUSTMENT_CREATED",
      "royalty_adjustment",
      res.lastInsertRowid,
      {
        artist_id: artistId,
        type: adjustmentType,
        amount_idr: signedAmount,
        reason,
      }
    );

    return NextResponse.json({ id: res.lastInsertRowid }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Adjustment failed" },
      { status: 400 }
    );
  }
}
