import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSessionUser, logAudit } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "artist" || !user.artist_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await getDb();
  const [artist, profile] = await Promise.all([
    db.get(
      "SELECT id, name, stage_name, email, country, bio FROM artists WHERE id = ?",
      [user.artist_id]
    ),
    db.get("SELECT * FROM artist_profiles WHERE artist_id = ?", [
      user.artist_id,
    ]),
  ]);

  return NextResponse.json({ user, artist, profile });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "artist" || !user.artist_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await getDb();
  try {
    const body = await req.json();
    const action = String(body.action ?? "update_profile");

    if (action === "change_password") {
      const currentPassword = String(body.current_password ?? "");
      const newPassword = String(body.new_password ?? "");
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters" },
          { status: 400 }
        );
      }
      const row = await db.get<{ password_hash: string }>(
        "SELECT password_hash FROM users WHERE id = ?",
        [user.id]
      );
      if (!row || !bcrypt.compareSync(currentPassword, row.password_hash)) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 400 }
        );
      }
      const hash = bcrypt.hashSync(newPassword, 10);
      await db.run(
        "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
        [hash, user.id]
      );
      await logAudit(db, user, "ARTIST_PASSWORD_CHANGED", "user", user.id, {});
      return NextResponse.json({ ok: true });
    }

    await db.run(
      `UPDATE artist_profiles
       SET phone = ?, bank_name = ?, bank_account_number = ?, bank_account_holder = ?,
           notification_email = ?, notification_payout = ?, notification_statement = ?,
           updated_at = datetime('now')
       WHERE artist_id = ?`,
      [
        String(body.phone ?? ""),
        String(body.bank_name ?? ""),
        String(body.bank_account_number ?? ""),
        String(body.bank_account_holder ?? ""),
        body.notification_email ? 1 : 0,
        body.notification_payout ? 1 : 0,
        body.notification_statement ? 1 : 0,
        user.artist_id,
      ]
    );

    await logAudit(
      db,
      user,
      "ARTIST_PROFILE_UPDATED",
      "artist_profile",
      user.artist_id,
      {}
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Profile update failed" },
      { status: 400 }
    );
  }
}
