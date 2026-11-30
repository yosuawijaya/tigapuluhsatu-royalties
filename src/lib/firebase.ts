import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, getFirestore, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import { getAnalytics, isSupported } from "firebase/analytics";

export const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    "AIzaSyDnEXLwqK1vEYdVs4GrsWtP6cmI5ApaRRI",
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    "tigapuluhsatu.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "tigapuluhsatu",
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    "tigapuluhsatu.firebasestorage.app",
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "1063607726638",
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
    "1:1063607726638:web:2ea6bcdc036d995297e5bf",
  measurementId:
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-780T2N1CGR",
};

export function getFirebaseApp(): FirebaseApp {
  return getApps().some((a) => a.name === "[DEFAULT]")
    ? getApp()
    : initializeApp(firebaseConfig);
}

export function getFirebaseAuth() {
  return getAuth(getFirebaseApp());
}

export function getFirestoreDb() {
  return getFirestore(getFirebaseApp(), "default");
}

export function getFirebaseStorage() {
  return getStorage(getFirebaseApp());
}

export async function initFirebaseAnalytics() {
  if (typeof window === "undefined") return null;
  if (!(await isSupported())) return null;
  return getAnalytics(getFirebaseApp());
}

export interface FirebaseAccountPayload {
  name: string;
  email: string;
  password: string;
  role: "super_admin" | "admin" | "artist";
  artistId?: number | null;
  stageName?: string;
  createdByEmail: string;
}

// Uses a secondary Firebase app so creating a new user does not sign out the active Super Admin.
export async function provisionFirebaseAccount(
  payload: FirebaseAccountPayload
): Promise<{ uid: string; syncedFirestore: boolean; warning?: string }> {
  const secondaryName = "tps-account-provisioner";
  const secondaryApp = getApps().some((a) => a.name === secondaryName)
    ? getApp(secondaryName)
    : initializeApp(firebaseConfig, secondaryName);

  const secondaryAuth = getAuth(secondaryApp);
  const cred = await createUserWithEmailAndPassword(
    secondaryAuth,
    payload.email.trim().toLowerCase(),
    payload.password
  );

  await updateProfile(cred.user, { displayName: payload.name.trim() });

  let syncedFirestore = false;
  let warning: string | undefined;

  try {
    const db = getFirestore(secondaryApp, "default");
    await setDoc(doc(db, "users", cred.user.uid), {
      uid: cred.user.uid,
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      role: payload.role,
      artist_id: payload.artistId ?? null,
      stage_name: payload.stageName ?? null,
      split_artist_pct: 90,
      split_label_pct: 10,
      status: "active",
      created_by: payload.createdByEmail,
      created_at: serverTimestamp(),
    });
    syncedFirestore = true;
  } catch (err) {
    warning =
      err instanceof Error
        ? `Firebase Auth created, but Firestore write failed: ${err.message}`
        : "Firebase Auth created, but Firestore rules blocked profile write.";
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }

  return { uid: cred.user.uid, syncedFirestore, warning };
}

export async function uploadCsvToFirebaseStorage(
  file: File,
  reportingPeriod: string
): Promise<{ path: string; downloadUrl: string } | null> {
  try {
    const storage = getFirebaseStorage();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `imports/${reportingPeriod || "general"}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, file);
    const downloadUrl = await getDownloadURL(storageRef);
    return { path: storagePath, downloadUrl };
  } catch {
    return null;
  }
}

export async function mirrorImportBatchToFirestore(batch: {
  batchId: number;
  filename: string;
  reportingPeriod: string;
  sourceCurrency: string;
  exchangeRate: number;
  validRows: number;
  totalNetIdr: number;
  storagePath?: string | null;
  uploadedBy: string;
}): Promise<boolean> {
  try {
    const db = getFirestoreDb();
    await setDoc(doc(db, "import_batches", String(batch.batchId)), {
      ...batch,
      created_at: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export const SUPER_ADMIN_FIRESTORE_TEMPLATE = `{
  "collection": "users",
  "documentId": "<FIREBASE_AUTH_UID>",
  "fields": {
    "uid": "<FIREBASE_AUTH_UID>",
    "name": "Aria Mahendra",
    "email": "superadmin@tigapuluhsatu.id",
    "role": "super_admin",
    "artist_id": null,
    "split_artist_pct": 90,
    "split_label_pct": 10,
    "status": "active",
    "permissions": [
      "users.create",
      "users.delete",
      "artists.manage",
      "catalog.manage",
      "royalties.import",
      "payouts.manage",
      "audit.read"
    ]
  }
}`;
