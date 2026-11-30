import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import {
  logAudit,
  SESSION_COOKIE_NAME,
  signSessionToken,
  type UserRole,
} from "@/lib/auth";
import { firebaseConfig } from "@/lib/firebase";

interface FirestoreDocResponse {
  fields?: {
    role?: { stringValue?: string };
    name?: { stringValue?: string };
    artist_id?: { integerValue?: string; stringValue?: string };
  };
}

async function fetchFirestoreUserProfile(
  uid: string,
  idToken: string
): Promise<{
  role: UserRole | null;
  name: string | null;
  artistId: number | null;
  permissionDenied: boolean;
}> {
  const databaseIds = ["default", "(default)"];
  let sawPermissionDenied = false;

  for (const dbId of databaseIds) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(uid)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: controller.signal,
      });

      if (res.status === 403) {
        sawPermissionDenied = true;
        continue;
      }
      if (!res.ok) continue;

      const doc = (await res.json()) as FirestoreDocResponse;
      const rawRole = doc.fields?.role?.stringValue?.trim();
      const role =
        rawRole === "super_admin" || rawRole === "admin" || rawRole === "artist"
          ? (rawRole as UserRole)
          : null;
      const name = doc.fields?.name?.stringValue?.trim() || null;
      const rawArtistId =
        doc.fields?.artist_id?.integerValue ?? doc.fields?.artist_id?.stringValue;
      const artistId = rawArtistId ? Number(rawArtistId) : null;

      return { role, name, artistId, permissionDenied: false };
    } catch {
      continue;
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    role: null,
    name: null,
    artistId: null,
    permissionDenied: sawPermissionDenied,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const idToken = String(body.idToken ?? "").trim();
    if (!idToken) {
      return NextResponse.json(
        { error: "Firebase ID token is required" },
        { status: 400 }
      );
    }

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      return NextResponse.json(
        { error: "Invalid Firebase authentication token" },
        { status: 401 }
      );
    }

    const lookupData = (await lookupRes.json()) as {
      users?: Array<{
        localId: string;
        email?: string;
        displayName?: string;
      }>;
    };
    const fbUser = lookupData.users?.[0];
    const email = fbUser?.email?.trim().toLowerCase();

    if (!fbUser || !email) {
      return NextResponse.json(
        { error: "Firebase account email could not be verified" },
        { status: 401 }
      );
    }

    const db = getDb();
    let user = db
      .prepare(
        "SELECT id, name, email, role, artist_id, is_active FROM users WHERE lower(email) = ?"
      )
      .get(email) as
      | {
          id: number;
          name: string;
          email: string;
          role: UserRole;
          artist_id: number | null;
          is_active: number;
        }
      | undefined;

    if (!user) {
      const fbProfile = await fetchFirestoreUserProfile(fbUser.localId, idToken);

      if (fbProfile.permissionDenied) {
        return NextResponse.json(
          {
            error:
              "Firebase Auth berhasil, tetapi Firestore Rules menolak akses baca /users. Buka Firebase Console > Firestore > Rules lalu izinkan: allow read: if request.auth != null;",
          },
          { status: 403 }
        );
      }

      if (!fbProfile.role) {
        return NextResponse.json(
          {
            error: `Akun Firebase (${email}) belum memiliki dokumen role valid di Firestore /users/${fbUser.localId}. Pastikan field 'role' berisi super_admin, admin, atau artist.`,
          },
          { status: 403 }
        );
      }

      const displayName =
        fbProfile.name || fbUser.displayName || email.split("@")[0];
      const randomHash = bcrypt.hashSync(fbUser.localId, 10);
      const res = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, artist_id, is_active)
           VALUES (?, ?, ?, ?, ?, 1)`
        )
        .run(
          displayName,
          email,
          randomHash,
          fbProfile.role,
          fbProfile.artistId
        );

      user = {
        id: Number(res.lastInsertRowid),
        name: displayName,
        email,
        role: fbProfile.role,
        artist_id: fbProfile.artistId,
        is_active: 1,
      };
    }

    if (!user.is_active) {
      return NextResponse.json(
        { error: "Account is deactivated" },
        { status: 403 }
      );
    }

    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      artist_id: user.artist_id,
    };

    const token = await signSessionToken(sessionUser);
    logAudit(db, sessionUser, "USER_LOGIN_FIREBASE", "user", user.id, {
      firebase_uid: fbUser.localId,
      role: user.role,
    });

    const res = NextResponse.json({ user: sessionUser, provider: "firebase" });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Firebase login failed" },
      { status: 500 }
    );
  }
}
