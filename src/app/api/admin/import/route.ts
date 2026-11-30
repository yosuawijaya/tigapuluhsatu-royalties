import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  autoGuessMapping,
  commitImportBatch,
  validateAndPreviewRows,
  type ColumnMapping,
} from "@/lib/csv-engine";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await getDb();
  const { searchParams } = new URL(req.url);
  const batchId = searchParams.get("batchId");

  if (batchId) {
    const [batch, rows] = await Promise.all([
      db.get(
        `SELECT ib.*, d.name AS distributor_name, u.name AS uploaded_by_name
         FROM import_batches ib
         JOIN distributors d ON d.id = ib.distributor_id
         LEFT JOIN users u ON u.id = ib.uploaded_by
         WHERE ib.id = ?`,
        [Number(batchId)]
      ),
      db.all(
        "SELECT * FROM import_rows WHERE batch_id = ? ORDER BY row_number ASC LIMIT 200",
        [Number(batchId)]
      ),
    ]);
    return NextResponse.json({ batch, rows });
  }

  const [distributors, batches] = await Promise.all([
    db.all("SELECT * FROM distributors WHERE is_active = 1 ORDER BY name ASC"),
    db.all(
      `SELECT ib.*, d.name AS distributor_name, u.name AS uploaded_by_name
       FROM import_batches ib
       JOIN distributors d ON d.id = ib.distributor_id
       LEFT JOIN users u ON u.id = ib.uploaded_by
       ORDER BY ib.id DESC
       LIMIT 30`
    ),
  ]);

  return NextResponse.json({ distributors, batches });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action ?? "preview");
    const db = await getDb();

    if (action === "guess_mapping") {
      const headers = Array.isArray(body.headers)
        ? body.headers.map(String)
        : [];
      return NextResponse.json({ mapping: autoGuessMapping(headers) });
    }

    const rows = Array.isArray(body.rows)
      ? (body.rows as Record<string, unknown>[])
      : [];
    const mapping = body.mapping as ColumnMapping;
    const defaultPeriod = String(body.reporting_period ?? "").trim();
    const exchangeRate = Number(body.exchange_rate ?? 1);
    const autoCreateCatalog = body.auto_create_catalog !== false;

    if (!rows.length) {
      return NextResponse.json(
        { error: "CSV contains no data rows" },
        { status: 400 }
      );
    }

    const summary = await validateAndPreviewRows(db, rows, mapping, {
      defaultPeriod,
      exchangeRate,
      autoCreateCatalog,
    });

    if (action === "preview") {
      return NextResponse.json({ summary });
    }

    if (action === "confirm") {
      const filename = String(body.filename ?? "import.csv");
      const distributorId = Number(body.distributor_id);
      const sourceCurrency = String(body.source_currency ?? "IDR").toUpperCase();
      const reportingPeriod =
        summary.rows.find((r) => r.reporting_period)?.reporting_period ||
        defaultPeriod ||
        new Date().toISOString().slice(0, 7);

      if (!distributorId) {
        return NextResponse.json(
          { error: "Distributor selection is required" },
          { status: 400 }
        );
      }

      const result = await commitImportBatch(db, {
        filename,
        distributorId,
        reportingPeriod,
        sourceCurrency,
        exchangeRate: sourceCurrency === "IDR" ? 1 : exchangeRate,
        uploadedBy: user.id,
        summary,
        autoCreateCatalog,
      });

      await logAudit(db, user, "CSV_IMPORT_CONFIRMED", "import_batch", result.batchId, {
        filename,
        distributor_id: distributorId,
        imported_rows: result.importedCount,
        skipped_rows: result.skippedCount,
        total_net_idr: summary.totalNetIdr,
      });

      return NextResponse.json({ result, summary }, { status: 201 });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "CSV processing failed" },
      { status: 400 }
    );
  }
}
