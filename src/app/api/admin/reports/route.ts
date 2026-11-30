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
  const reportType = searchParams.get("type") || "monthly";
  const from = searchParams.get("from") || "";
  const to = searchParams.get("to") || "";
  const artistId = searchParams.get("artistId") || "";

  const conditions = ["1=1"];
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
  const whereSql = conditions.join(" AND ");

  let rows: Record<string, unknown>[] = [];
  let columns: { key: string; label: string; format?: "idr" | "number" | "text" }[] = [];

  if (reportType === "monthly") {
    columns = [
      { key: "period", label: "Reporting Period", format: "text" },
      { key: "streams", label: "Streams", format: "number" },
      { key: "gross_idr", label: "Gross Revenue (IDR)", format: "idr" },
      { key: "net_idr", label: "Net Royalty (IDR)", format: "idr" },
      { key: "artist_earnings_idr", label: "Artist Share (IDR)", format: "idr" },
      { key: "label_earnings_idr", label: "Label Share (IDR)", format: "idr" },
    ];
    rows = db
      .prepare(
        `SELECT rt.reporting_period AS period,
                COALESCE(SUM(rt.streams), 0) AS streams,
                COALESCE(SUM(rt.converted_idr_gross), 0) AS gross_idr,
                COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
                COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
                COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
         FROM royalty_transactions rt
         JOIN royalty_allocations ra ON ra.transaction_id = rt.id
         WHERE ${whereSql}
         GROUP BY rt.reporting_period
         ORDER BY rt.reporting_period DESC`
      )
      .all(...params);
  } else if (reportType === "artist") {
    columns = [
      { key: "artist_name", label: "Artist", format: "text" },
      { key: "streams", label: "Streams", format: "number" },
      { key: "net_idr", label: "Net Royalty (IDR)", format: "idr" },
      { key: "artist_earnings_idr", label: "Artist Earnings (IDR)", format: "idr" },
      { key: "label_earnings_idr", label: "Label Earnings (IDR)", format: "idr" },
    ];
    rows = db
      .prepare(
        `SELECT a.stage_name AS artist_name,
                COALESCE(SUM(rt.streams), 0) AS streams,
                COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
                COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
                COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
         FROM royalty_transactions rt
         JOIN royalty_allocations ra ON ra.transaction_id = rt.id
         JOIN artists a ON a.id = rt.artist_id
         WHERE ${whereSql}
         GROUP BY a.id
         ORDER BY net_idr DESC`
      )
      .all(...params);
  } else if (reportType === "platform") {
    columns = [
      { key: "platform", label: "Platform", format: "text" },
      { key: "streams", label: "Streams", format: "number" },
      { key: "net_idr", label: "Net Royalty (IDR)", format: "idr" },
      { key: "artist_earnings_idr", label: "Artist Earnings (IDR)", format: "idr" },
      { key: "label_earnings_idr", label: "Label Earnings (IDR)", format: "idr" },
    ];
    rows = db
      .prepare(
        `SELECT rt.platform,
                COALESCE(SUM(rt.streams), 0) AS streams,
                COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
                COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr,
                COALESCE(SUM(ra.label_earnings_idr), 0) AS label_earnings_idr
         FROM royalty_transactions rt
         JOIN royalty_allocations ra ON ra.transaction_id = rt.id
         WHERE ${whereSql}
         GROUP BY rt.platform
         ORDER BY net_idr DESC`
      )
      .all(...params);
  } else if (reportType === "track") {
    columns = [
      { key: "track_title", label: "Track Title", format: "text" },
      { key: "isrc", label: "ISRC", format: "text" },
      { key: "artist_name", label: "Artist", format: "text" },
      { key: "streams", label: "Streams", format: "number" },
      { key: "net_idr", label: "Net Royalty (IDR)", format: "idr" },
      { key: "artist_earnings_idr", label: "Artist Earnings (IDR)", format: "idr" },
    ];
    rows = db
      .prepare(
        `SELECT t.title AS track_title, t.isrc, a.stage_name AS artist_name,
                COALESCE(SUM(rt.streams), 0) AS streams,
                COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
                COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
         FROM royalty_transactions rt
         JOIN royalty_allocations ra ON ra.transaction_id = rt.id
         JOIN tracks t ON t.id = rt.track_id
         JOIN artists a ON a.id = rt.artist_id
         WHERE ${whereSql}
         GROUP BY t.id
         ORDER BY net_idr DESC`
      )
      .all(...params);
  } else if (reportType === "payout") {
    const pConds = ["1=1"];
    const pParams: (string | number)[] = [];
    if (artistId) {
      pConds.push("p.artist_id = ?");
      pParams.push(Number(artistId));
    }
    columns = [
      { key: "payment_date", label: "Payment Date", format: "text" },
      { key: "artist_name", label: "Artist", format: "text" },
      { key: "payment_method", label: "Method", format: "text" },
      { key: "payment_reference", label: "Reference", format: "text" },
      { key: "status", label: "Status", format: "text" },
      { key: "amount_idr", label: "Amount (IDR)", format: "idr" },
    ];
    rows = db
      .prepare(
        `SELECT p.payment_date, a.stage_name AS artist_name, p.payment_method,
                p.payment_reference, p.status, p.amount_idr
         FROM payouts p
         JOIN artists a ON a.id = p.artist_id
         WHERE ${pConds.join(" AND ")}
         ORDER BY p.payment_date DESC, p.id DESC`
      )
      .all(...pParams);
  }

  const artists = db
    .prepare("SELECT id, stage_name FROM artists ORDER BY stage_name ASC")
    .all();

  return NextResponse.json({ reportType, columns, rows, artists });
}
