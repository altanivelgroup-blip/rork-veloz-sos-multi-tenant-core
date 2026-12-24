import { collection, doc, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { ensureUser, firebaseServices } from "./firebase";
import { stateCodeAt } from "./state-code";

export type IncidentStatus = "ACTIVE" | "VENDOR_ASSIGNED" | "EN_ROUTE" | "RESOLVED";

export type Fix = {
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
};

export type ChatItem = {
  id: string;
  senderId: string;
  senderRole: string;
  text: string;
  imageUrl: string | null;
};

export function newIncidentId() {
  return doc(collection(firebaseServices().db, "sosIncidents")).id;
}

/** Writes the incident, its chat thread and the opening message in one atomic batch. */
export async function activateIncident(id: string, fix: Fix | null, locationNote: string) {
  const user = await ensureUser();
  const { db } = firebaseServices();
  const batch = writeBatch(db);
  batch.set(doc(db, "sosIncidents", id), {
    sourceApp: "VELOZ_SOS",
    serviceTier: "PASSENGER",
    status: "ACTIVE" satisfies IncidentStatus,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    telemetry: {
      lat: fix?.lat ?? null,
      lng: fix?.lng ?? null,
      accuracy: fix?.accuracy ?? null,
      heading: fix?.heading ?? null,
      speed: fix?.speed ?? null,
      stateCode: fix ? stateCodeAt(fix.lat, fix.lng) : null,
      gpsVerified: fix !== null,
      locationNote: locationNote || null,
    },
  });
  batch.set(doc(db, "sosMessages", id), {
    incidentId: id,
    sourceApp: "VELOZ_SOS",
    participants: [user.uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastMessage: "SOS activated",
  });
  batch.set(doc(collection(db, "sosMessages", id, "items")), {
    senderId: user.uid,
    senderRole: "SYSTEM",
    text: "SOS activated",
    imageUrl: null,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

async function addItem(id: string, text: string, imageUrl: string | null, senderRole = "DRIVER") {
  const user = await ensureUser();
  const { db } = firebaseServices();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "sosMessages", id, "items")), {
    senderId: user.uid,
    senderRole,
    text,
    imageUrl,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, "sosMessages", id), { lastMessage: text || "Photo", updatedAt: serverTimestamp() });
  await batch.commit();
}

export const sendMessage = (id: string, text: string) => addItem(id, text, null);

export async function sendPhoto(id: string, file: File) {
  await ensureUser();
  const target = ref(firebaseServices().storage, `sos_uploads/${id}/${Date.now()}.jpg`);
  await uploadBytes(target, file, { contentType: file.type });
  await addItem(id, "", await getDownloadURL(target));
}

export async function resolveIncident(id: string) {
  await updateDoc(doc(firebaseServices().db, "sosIncidents", id), {
    status: "RESOLVED" satisfies IncidentStatus,
    resolvedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await addItem(id, "Marked resolved by the driver", null, "SYSTEM");
}
