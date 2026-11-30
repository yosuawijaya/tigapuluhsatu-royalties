import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";

const VALID_STATUSES = new Set([
  "Pending",
  "Processing",
  "Paid",
  "Failed",
  "Cancelled",
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const payoutId = Number(id);
  const db = getDb();

  const existing = db
    .prepare("SELECT * FROM payouts WHERE id = ?")
    .get(payoutId) as
    | {
        id: number;
        artist_id: number;
        amount_idr: number;
        status: string;
        payment_reference: string;
        payment_date: string;
        notes: string;
      }
    | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Payout not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const newStatus = String(body.status ?? existing.status);
    const paymentReference = String(
      body.payment_reference ?? existing.payment_reference
    ).trim();
    const paymentDate = String(body.payment_date ?? existing.payment_date).trim();
    const notes = String(body.notes ?? existing.notes).trim();

    if (!VALID_STATUSES.has(newStatus)) {
      return NextResponse.json({ error: "Invalid payout status" }, { status: 400 });
    }

    db.exec("BEGIN IMMEDIATE;");
    try {
      db.prepare(
        `UPDATE payouts
         SET status = ?, payment_reference = ?, payment_date = ?, notes = ?, updated_by = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(newStatus, paymentReference, paymentDate, notes, user.id, payoutId);

      db.prepare(
        `INSERT INTO payout_transactions (payout_id, artist_id, event_type, previous_status, new_status, amount_idr, payment_reference, notes, actor_id)
         VALUES (?, ?, 'STATUS_CHANGED', ?, ?, ?, ?, ?, ?)`
      ).run(
        payoutId,
        existing.artist_id,
        existing.status,
        newStatus,
        existing.amount_idr,
        paymentReference,
        notes || `Status changed from ${existing.status} to ${newStatus}`,
        user.id
      );

      logAudit(db, user, "PAYOUT_STATUS_UPDATED", "payout", payoutId, {
        previous_status: existing.status,
        new_status: newStatus,
        amount_idr: existing.amount_idr,
        payment_reference: paymentReference,
      });

      db.exec("COMMIT;");
      return NextResponse.json({ ok: true });
    } catch (e) {
      db.exec("ROLLBACK;");
      throw e;
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update payout" },
      { status: 400 }
    );
  }
}
