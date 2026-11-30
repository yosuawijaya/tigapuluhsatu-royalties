import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import {
  canPerformAdminAction,
  canPerformSuperAdminAction,
  getSessionUser,
  logAudit,
} from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await getDb();
  const isSuperAdmin = canPerformSuperAdminAction(user);

  const [settingRows, distributors, users, auditLogs] = await Promise.all([
    db.all<{ key: string; value_json: string; updated_at: string }>(
      "SELECT key, value_json, updated_at FROM app_settings"
    ),
    db.all("SELECT * FROM distributors ORDER BY name ASC"),
    isSuperAdmin
      ? db.all(
          `SELECT u.id, u.name, u.email, u.role, u.artist_id, u.is_active, u.created_at,
                  a.stage_name AS artist_stage_name
           FROM users u
           LEFT JOIN artists a ON a.id = u.artist_id
           ORDER BY u.id ASC`
        )
      : Promise.resolve([]),
    isSuperAdmin
      ? db.all("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100")
      : Promise.resolve([]),
  ]);

  const settings: Record<string, unknown> = {};
  for (const r of settingRows) {
    settings[r.key] = JSON.parse(r.value_json);
  }

  return NextResponse.json({
    settings,
    distributors,
    users,
    auditLogs,
    isSuperAdmin,
  });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!canPerformAdminAction(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action ?? "");
    const db = await getDb();

    if (action === "update_setting") {
      const key = String(body.key ?? "");
      if (
        ![
          "label_info",
          "currency_settings",
          "royalty_settings",
          "notification_settings",
        ].includes(key)
      ) {
        return NextResponse.json({ error: "Invalid setting key" }, { status: 400 });
      }
      await db.run(
        `INSERT INTO app_settings (key, value_json, updated_by, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = datetime('now')`,
        [key, JSON.stringify(body.value ?? {}), user.id]
      );

      await logAudit(db, user, "SETTING_UPDATED", "app_setting", key, {});
      return NextResponse.json({ ok: true });
    }

    if (action === "create_distributor") {
      const name = String(body.name ?? "").trim();
      const code = String(
        body.code ?? name.toLowerCase().replace(/[^a-z0-9]/g, "")
      ).trim();
      const defaultCurrency = String(body.default_currency ?? "IDR").toUpperCase();
      const columnMapping = body.column_mapping ?? {};
      if (!name || !code) {
        return NextResponse.json({ error: "Name and code required" }, { status: 400 });
      }
      const res = await db.run(
        `INSERT INTO distributors (name, code, default_currency, column_mapping_json, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [name, code, defaultCurrency, JSON.stringify(columnMapping)]
      );
      await logAudit(
        db,
        user,
        "DISTRIBUTOR_CREATED",
        "distributor",
        res.lastInsertRowid,
        { name }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "create_user") {
      if (!canPerformSuperAdminAction(user)) {
        return NextResponse.json(
          { error: "Only Super Admin can manage accounts" },
          { status: 403 }
        );
      }
      const name = String(body.name ?? "").trim();
      const stageName = String(body.stage_name ?? "").trim() || name;
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const role = String(body.role ?? "admin");
      if (
        !name ||
        !email ||
        password.length < 6 ||
        !["super_admin", "admin", "artist"].includes(role)
      ) {
        return NextResponse.json(
          { error: "Valid name, email, role, and password (min 6 chars) required" },
          { status: 400 }
        );
      }

      const hash = bcrypt.hashSync(password, 10);
      const created = await db.transaction(async (tx) => {
        let linkedArtistId: number | null = null;
        if (role === "artist") {
          const existingArtist = await tx.get<{ id: number }>(
            "SELECT id FROM artists WHERE lower(email) = ?",
            [email]
          );

          if (existingArtist) {
            linkedArtistId = Number(existingArtist.id);
          } else {
            const artistRes = await tx.run(
              `INSERT INTO artists (name, stage_name, email, status, bio, country)
               VALUES (?, ?, ?, 'active', '', 'Indonesia')`,
              [name, stageName, email]
            );
            linkedArtistId = artistRes.lastInsertRowid;

            await tx.run(
              `INSERT INTO artist_profiles (artist_id, legal_name, bank_account_holder)
               VALUES (?, ?, ?)`,
              [linkedArtistId, name, name]
            );

            const agrRes = await tx.run(
              `INSERT INTO artist_agreements (artist_id, title, artist_percentage, label_percentage, effective_date, status, notes, created_by)
               VALUES (?, 'TIGAPULUHSATU Standard Split 90/10', 90, 10, date('now'), 'active', 'Standard 90% artist / 10% label', ?)`,
              [linkedArtistId, user.id]
            );

            await tx.run(
              `INSERT INTO royalty_splits (scope_type, artist_id, artist_percentage, label_percentage, effective_date, status, agreement_id, created_by)
               VALUES ('artist', ?, 90, 10, date('now'), 'active', ?, ?)`,
              [linkedArtistId, agrRes.lastInsertRowid, user.id]
            );
          }
        }

        const res = await tx.run(
          `INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`,
          [role === "artist" ? stageName : name, email, hash, role, linkedArtistId]
        );

        await logAudit(tx, user, "USER_CREATED", "user", res.lastInsertRowid, {
          email,
          role,
          artist_id: linkedArtistId,
        });
        return { id: res.lastInsertRowid, artist_id: linkedArtistId };
      });

      return NextResponse.json({ ok: true, ...created }, { status: 201 });
    }

    if (action === "delete_user") {
      if (!canPerformSuperAdminAction(user)) {
        return NextResponse.json(
          { error: "Only Super Admin can delete accounts" },
          { status: 403 }
        );
      }
      const targetId = Number(body.user_id);
      if (!targetId || targetId === user.id) {
        return NextResponse.json(
          { error: "Cannot delete your own active account" },
          { status: 400 }
        );
      }
      await db.run("DELETE FROM users WHERE id = ?", [targetId]);
      await logAudit(db, user, "USER_DELETED", "user", targetId, {});
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Settings update failed" },
      { status: 400 }
    );
  }
}
