import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

const PROJECT_ID = "veloz-os";
const APP_NAME = "veloz-sos-admin";

export function firebaseAdmin() {
  const existing = getApps().find(app => app.name === APP_NAME);

  if (existing) return existing;

  const raw = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON;

  if (!raw) {
    throw new Error("Veloz SOS Firebase server credentials are not configured");
  }

  const account = JSON.parse(raw);

  if (account.project_id !== PROJECT_ID) {
    throw new Error("Incorrect Firebase project");
  }

  return initializeApp({
    credential: cert(account),
    projectId: PROJECT_ID,
    storageBucket: "veloz-os.firebasestorage.app"
  }, APP_NAME);
}

export function sosFirestore() {
  return getFirestore(firebaseAdmin());
}

export function sosStorage() {
  return getStorage(firebaseAdmin());
}

export async function verifyFirebaseUser(request: Request) {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);

  if (!match) return null;

  const auth = getAuth(firebaseAdmin());

  try {
    const user = await auth.verifyIdToken(match[1], true);
    if (user.firebase.sign_in_provider === "anonymous") return null;
    return user;
  } catch {
    return null;
  }
}
