import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "artist" || !user.artist_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const artistId = user.artist_id;
  const db = getDb();
  const { searchParams } = new URL(req.url);
  const reportType = searchParams.get("type") || "monthly";
  const period = searchParams.get("period") || "";

  const conditions = ["rt.artist_id = ?"];
  const params: (string | number)[] = [artistId];
  if (period) {
    conditions.push("rt.reporting_period = ?");
    params.push(period);
  }
  const whereSql = conditions.join(" AND ");

  let columns: { key: string; label: string; format?: "idr" | "number" | "text" }[] = [];
  let rows: Record<string, unknown>[] = [];

  if (reportType === "monthly") {
    columns = [
      { key: "period", label: "Reporting Period", format: "text" },
      { key: "streams", label: "Streams", format: "number" },
      { key: "net_idr", label: "Total Net Royalty (IDR)", format: "idr" },
      { key: "artist_earnings_idr", label: "Your Earnings (IDR)", format: "idr" },
    ];
    rows = db
      .prepare(
        `SELECT rt.reporting_period AS period,
                COALESCE(SUM(rt.streams), 0) AS streams,
                COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
                COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
         FROM royalty_transactions rt
         JOIN royalty_allocations ra ON ra.transaction_id = rt.id
         WHERE ${whereSql}
         GROUP BY rt.reporting_period
         ORDER BY rt.reporting_period DESC`
      )
      .all(...params);
  } else if (reportType === "track") {
    columns = [
      { key: "track_title", label: "Track Title", format: "text" },
      { key: "isrc", label: "ISRC", format: "text" },
      { key: "streams", label: "Streams", format: "number" },
      { key: "net_idr", label: "Total Net Royalty (IDR)", format: "idr" },
      { key: "artist_earnings_idr", label: "Your Earnings (IDR)", format: "idr" },
    ];
    rows = db
      .prepare(
        `SELECT t.title AS track_title, t.isrc,
                COALESCE(SUM(rt.streams), 0) AS streams,
                COALESCE(SUM(rt.converted_idr_net), 0) AS net_idr,
                COALESCE(SUM(ra.artist_earnings_idr), 0) AS artist_earnings_idr
         FROM royalty_transactions rt
         JOIN royalty_allocations ra ON ra.transaction_id = rt.id
         JOIN tracks t ON t.id = rt.track_id
         WHERE ${whereSql}
         GROUP BY t.id
         ORDER BY artist_earnings_idr DESC`
      )
      .all(...params);
  } else if (reportType === "platform") {
    columns = [
      { key: "platform", label: "Platform", format: "text" },
      { key: "streams", label: "Streams", format: "number" },
      { key: "net_idr", label: "Total Net Royalty (IDR)", format: "idr" },
      { key: "artist_earnings_idr", label: "Your Earnings (IDR)", format: "idr" },
    ];
    rows = db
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
  }

  const artist = db
    .prepare("SELECT stage_name, name FROM artists WHERE id = ?")
    .get(artistId);

  const periods = db
    .prepare(
      "SELECT DISTINCT reporting_period FROM royalty_transactions WHERE artist_id = ? ORDER BY reporting_period DESC"
    )
    .all(artistId)
    .map((r) => String(r.reporting_period));

  return NextResponse.json({ reportType, columns, rows, artist, periods });
}
