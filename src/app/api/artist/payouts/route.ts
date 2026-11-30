import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getArtistBalance } from "@/lib/royalty-engine";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "artist" || !user.artist_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const artistId = user.artist_id;
  const db = await getDb();

  const [balance, payouts] = await Promise.all([
    getArtistBalance(db, artistId),
    db.all(
      `SELECT id, amount_idr, status, payment_method, payment_reference, payment_date, notes, created_at
       FROM payouts
       WHERE artist_id = ?
       ORDER BY id DESC`,
      [artistId]
    ),
  ]);

  return NextResponse.json({ balance, payouts });
}
