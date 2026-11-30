import { NextRequest, NextResponse } from "next/server";
import { canPerformAdminAction, getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getArtistBalance } from "@/lib/royalty-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await getDb();

  const [artists, payouts, payoutTransactions] = await Promise.all([
    db.all<Record<string, unknown>>(
      `SELECT a.id, a.stage_name, a.name, ap.bank_name, ap.bank_account_number, ap.bank_account_holder
       FROM artists a
       LEFT JOIN artist_profiles ap ON ap.artist_id = a.id
       ORDER BY a.stage_name ASC`
    ),
    db.all(
      `SELECT p.*, a.stage_name AS artist_name, a.name AS artist_legal_name
       FROM payouts p
       JOIN artists a ON a.id = p.artist_id
       ORDER BY p.id DESC`
    ),
    db.all(
      `SELECT pt.*, a.stage_name AS artist_name, u.name AS actor_name
       FROM payout_transactions pt
       JOIN artists a ON a.id = pt.artist_id
       LEFT JOIN users u ON u.id = pt.actor_id
       ORDER BY pt.id DESC
       LIMIT 50`
    ),
  ]);

  const artistBalances = await Promise.all(
    artists.map(async (a) => ({
      ...a,
      balance: await getArtistBalance(db, Number(a.id)),
    }))
  );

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

    const db = await getDb();
    const balance = await getArtistBalance(db, artistId);
    if (amountIdr > balance.availableBalanceIdr) {
      return NextResponse.json(
        {
          error: `Requested amount (${amountIdr}) exceeds artist available balance (${balance.availableBalanceIdr})`,
        },
        { status: 400 }
      );
    }

    const payoutId = await db.transaction(async (tx) => {
      const res = await tx.run(
        `INSERT INTO payouts (artist_id, amount_idr, status, payment_method, payment_reference, payment_date, notes, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          artistId,
          amountIdr,
          initialStatus,
          paymentMethod,
          paymentReference,
          paymentDate,
          notes,
          user.id,
          user.id,
        ]
      );

      const id = res.lastInsertRowid;
      await tx.run(
        `INSERT INTO payout_transactions (payout_id, artist_id, event_type, previous_status, new_status, amount_idr, payment_reference, notes, actor_id)
         VALUES (?, ?, 'CREATED', '', ?, ?, ?, ?, ?)`,
        [
          id,
          artistId,
          initialStatus,
          amountIdr,
          paymentReference,
          notes || "Payout created",
          user.id,
        ]
      );

      await logAudit(tx, user, "PAYOUT_CREATED", "payout", id, {
        artist_id: artistId,
        amount_idr: amountIdr,
        status: initialStatus,
        payment_reference: paymentReference,
      });

      return id;
    });

    return NextResponse.json({ id: payoutId }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create payout" },
      { status: 400 }
    );
  }
}
