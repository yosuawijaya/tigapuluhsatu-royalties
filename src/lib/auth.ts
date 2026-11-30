import { cookies } from "next/headers";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type SessionUser,
  type UserRole,
} from "./session";

export {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  type SessionUser,
  type UserRole,
};

export async function getSessionUser(
  dbOverride?: DatabaseSync
): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  const db = dbOverride ?? getDb();
  const row = db
    .prepare(
      "SELECT id, name, email, role, artist_id, is_active FROM users WHERE id = ? OR lower(email) = ?"
    )
    .get(decoded.id, decoded.email.trim().toLowerCase()) as
    | {
        id: number;
        name: string;
        email: string;
        role: UserRole;
        artist_id: number | null;
        is_active: number;
      }
    | undefined;

  if (row) {
    if (!row.is_active) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      artist_id: row.artist_id,
    };
  }

  // Re-hydrate verified JWT user into fresh serverless /tmp SQLite instances (e.g. Vercel).
  try {
    const inserted = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
         VALUES (?, ?, 'jwt-rehydrated', ?, ?, 1)`
      )
      .run(
        decoded.name || decoded.email.split("@")[0],
        decoded.email.trim().toLowerCase(),
        decoded.role,
        decoded.artist_id
      );

    return {
      id: Number(inserted.lastInsertRowid),
      name: decoded.name || decoded.email.split("@")[0],
      email: decoded.email.trim().toLowerCase(),
      role: decoded.role,
      artist_id: decoded.artist_id,
    };
  } catch {
    return decoded;
  }
}

export function isAdminRole(role: UserRole): boolean {
  return role === "super_admin" || role === "admin";
}

export function canPerformAdminAction(user: SessionUser | null): user is SessionUser {
  return Boolean(user && isAdminRole(user.role));
}

export function canPerformSuperAdminAction(
  user: SessionUser | null
): user is SessionUser {
  return Boolean(user && user.role === "super_admin");
}

export function logAudit(
  db: DatabaseSync,
  actor: SessionUser | null,
  action: string,
  entityType: string,
  entityId: string | number,
  details: Record<string, unknown> = {},
  ipAddress = "127.0.0.1"
): void {
  db.prepare(
    `INSERT INTO audit_logs (user_id, user_email, user_role, action, entity_type, entity_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    actor?.id ?? null,
    actor?.email ?? "system",
    actor?.role ?? "system",
    action,
    entityType,
    String(entityId),
    JSON.stringify(details),
    ipAddress
  );
}
