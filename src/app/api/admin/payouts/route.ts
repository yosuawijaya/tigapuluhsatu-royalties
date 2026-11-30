import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getArtistBalance } from "@/lib/royalty-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();

  const artists = db
    .prepare(
      `SELECT a.id, a.stage_name, a.name, ap.bank_name, ap.bank_account_number, ap.bank_account_holder
       FROM artists a
       LEFT JOIN artist_profiles ap ON ap.artist_id = a.id
       ORDER BY a.stage_name ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const artistBalances = artists.map((a) => ({
    ...a,
    balance: getArtistBalance(db, Number(a.id)),
  }));

  const payouts = db
    .prepare(
      `SELECT p.*, a.stage_name AS artist_name, a.name AS artist_legal_name
       FROM payouts p
       JOIN artists a ON a.id = p.artist_id
       ORDER BY p.id DESC`
    )
    .all();

  const payoutTransactions = db
    .prepare(
      `SELECT pt.*, a.stage_name AS artist_name, u.name AS actor_name
       FROM payout_transactions pt
       JOIN artists a ON a.id = pt.artist_id
       LEFT JOIN users u ON u.id = pt.actor_id
       ORDER BY pt.id DESC
       LIMIT 50`
    )
    .all();

  return NextResponse.json({
    artistBalances,
    payouts,
    payoutTransactions,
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
    const amountIdr = Math.round(Number(body.amount_idr ?? 0));
    const paymentMethod = String(body.payment_method ?? "").trim();
    const paymentReference = String(body.payment_reference ?? "").trim();
    const paymentDate =
      String(body.payment_date ?? "").trim() ||
      new Date().toISOString().slice(0, 10);
    const notes = String(body.notes ?? "").trim();
    const initialStatus = String(body.status ?? "Pending") as
      | "Pending"
      | "Processing"
      | "Paid";

    if (!artistId || !amountIdr || amountIdr <= 0 || !paymentMethod) {
      return NextResponse.json(
        { error: "Artist, positive amount, and payment method are required" },
        { status: 400 }
      );
    }

    if (!["Pending", "Processing", "Paid"].includes(initialStatus)) {
      return NextResponse.json({ error: "Invalid initial status" }, { status: 400 });
    }

    const db = getDb();
    const balance = getArtistBalance(db, artistId);
    if (amountIdr > balance.availableBalanceIdr) {
      return NextResponse.json(
        {
          error: `Requested amount (${amountIdr}) exceeds artist available balance (${balance.availableBalanceIdr})`,
        },
        { status: 400 }
      );
    }

    db.exec("BEGIN IMMEDIATE;");
    try {
      const res = db
        .prepare(
          `INSERT INTO payouts (artist_id, amount_idr, status, payment_method, payment_reference, payment_date, notes, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          artistId,
          amountIdr,
          initialStatus,
          paymentMethod,
          paymentReference,
          paymentDate,
          notes,
          user.id,
          user.id
        );

      const payoutId = Number(res.lastInsertRowid);
      db.prepare(
        `INSERT INTO payout_transactions (payout_id, artist_id, event_type, previous_status, new_status, amount_idr, payment_reference, notes, actor_id)
         VALUES (?, ?, 'CREATED', '', ?, ?, ?, ?, ?)`
      ).run(
        payoutId,
        artistId,
        initialStatus,
        amountIdr,
        paymentReference,
        notes || "Payout created",
        user.id
      );

      logAudit(db, user, "PAYOUT_CREATED", "payout", payoutId, {
        artist_id: artistId,
        amount_idr: amountIdr,
        status: initialStatus,
        payment_reference: paymentReference,
      });

      db.exec("COMMIT;");
      return NextResponse.json({ id: payoutId }, { status: 201 });
    } catch (e) {
      db.exec("ROLLBACK;");
      throw e;
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create payout" },
      { status: 400 }
    );
  }
}
