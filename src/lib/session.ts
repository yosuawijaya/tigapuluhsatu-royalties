import { SignJWT, jwtVerify } from "jose";

export type UserRole = "super_admin" | "admin" | "artist";

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  artist_id: number | null;
}

export const SESSION_COOKIE_NAME = "tps_session";

function getJwtSecret(): Uint8Array {
  const raw =
    process.env.SESSION_SECRET ||
    "tigapuluhsatu-royalty-mvp-secret-key-2026-change-in-prod";
  return new TextEncoder().encode(raw);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    artist_id: user.artist_id,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.role || !payload.email) return null;
    return {
      id: Number(payload.sub),
      name: String(payload.name ?? ""),
      email: String(payload.email),
      role: payload.role as UserRole,
      artist_id:
        payload.artist_id !== null && payload.artist_id !== undefined
          ? Number(payload.artist_id)
          : null,
    };
  } catch {
    return null;
  }
}
