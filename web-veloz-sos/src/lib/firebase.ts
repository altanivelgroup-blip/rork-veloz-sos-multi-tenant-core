import { getApps, initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, type User } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Shared VelozOS Firebase project. The web API key and app ID are public values from
// Firebase console > Project settings > Your apps; access is enforced by security rules.
const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
const appId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;

export const firebaseConfigured = Boolean(apiKey && appId);

export function firebaseServices() {
  if (!apiKey || !appId) throw new Error("Firebase is not connected");
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey,
      appId,
      projectId: "veloz-os",
      authDomain: "veloz-os.firebaseapp.com",
      storageBucket: "veloz-os.firebasestorage.app",
    });
  return { auth: getAuth(app), db: getFirestore(app), storage: getStorage(app) };
}

/** Returns the current user, signing in anonymously when there is none. */
export async function ensureUser(): Promise<User> {
  const { auth } = firebaseServices();
  await auth.authStateReady();
  return auth.currentUser ?? (await signInAnonymously(auth)).user;
}
