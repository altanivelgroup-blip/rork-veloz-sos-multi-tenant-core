import { collection, doc, serverTimestamp, updateDoc, writeBatch } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { ensureUser, firebaseServices } from "./firebase";
import { stateCodeAt } from "./state-code";

export type IncidentStatus = "ACTIVE" | "ACKNOWLEDGED" | "DISPATCHED" | "RESOLVED";
export type SafetyStatus = "SAFE" | "NEEDS_POLICE" | "UNCONFIRMED";
export type SenderRole = "MOTORIST" | "CENTRAL_OPS" | "VENDOR" | "SYSTEM";
export type MessageType = "text" | "safety_checkin" | "vendor_assigned" | "system" | "photo";

export type Fix = {
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
};

export type Telemetry = {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  stateCode: string | null;
  gpsVerified: boolean;
  locationNote: string | null;
};

export type IncidentDoc = {
  status: string;
  acknowledgedAt?: unknown;
  acknowledgedByName?: string | null;
  safetyConfirmed?: boolean | null;
  safetyStatus?: string | null;
  safetyConfirmedAt?: unknown;
  assignedVendorId?: string | null;
  assignedVendorName?: string | null;
  assignedVendorPhone?: string | null;
  assignedVendorType?: string | null;
  assignedVendorEtaMinutes?: number | null;
  resolvedAt?: unknown;
  telemetry?: Telemetry | null;
};

export type ChatItem = {
  id: string;
  senderId: string;
  senderRole: string;
  senderName: string | null;
  messageType: string | null;
  text: string;
  photoUrl: string | null;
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
    acknowledgedAt: null,
    acknowledgedByName: null,
    safetyConfirmed: null,
    safetyStatus: "UNCONFIRMED" satisfies SafetyStatus,
    safetyConfirmedAt: null,
    assignedVendorId: null,
    assignedVendorName: null,
    assignedVendorPhone: null,
    assignedVendorType: null,
    assignedVendorEtaMinutes: null,
    resolvedAt: null,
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
    senderRole: "SYSTEM" satisfies SenderRole,
    senderName: "VelozSOS",
    messageType: "system" satisfies MessageType,
    text: "SOS activated",
    photoUrl: null,
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

async function addItem(
  id: string,
  fields: { text: string; photoUrl: string | null; senderRole: SenderRole; senderName: string; messageType: MessageType },
) {
  const user = await ensureUser();
  const { db } = firebaseServices();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "sosMessages", id, "items")), {
    senderId: user.uid,
    senderRole: fields.senderRole,
    senderName: fields.senderName,
    messageType: fields.messageType,
    text: fields.text,
    photoUrl: fields.photoUrl,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, "sosMessages", id), { lastMessage: fields.text || "Photo", updatedAt: serverTimestamp() });
  await batch.commit();
}

export const sendMessage = (id: string, text: string) =>
  addItem(id, { text, photoUrl: null, senderRole: "MOTORIST", senderName: "Motorist", messageType: "text" });

export async function sendPhoto(id: string, file: File) {
  await ensureUser();
  const target = ref(firebaseServices().storage, `sos_uploads/${id}/${Date.now()}.jpg`);
  await uploadBytes(target, file, { contentType: file.type });
  await addItem(id, { text: "", photoUrl: await getDownloadURL(target), senderRole: "MOTORIST", senderName: "Motorist", messageType: "photo" });
}

/** One-tap safety check-in: incident fields and the chat timeline entry land together. */
export async function confirmSafety(id: string, safe: boolean) {
  const user = await ensureUser();
  const { db } = firebaseServices();
  const batch = writeBatch(db);
  batch.update(doc(db, "sosIncidents", id), {
    safetyConfirmed: safe,
    safetyStatus: (safe ? "SAFE" : "NEEDS_POLICE") satisfies SafetyStatus,
    safetyConfirmedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const text = safe
    ? "Safety Check-In Confirmed: Driver confirmed they are in a safe location."
    : "Urgent: Driver reported they are NOT in a safe location and may need police assistance.";
  batch.set(doc(collection(db, "sosMessages", id, "items")), {
    senderId: user.uid,
    senderRole: "MOTORIST" satisfies SenderRole,
    senderName: "Motorist",
    messageType: "safety_checkin" satisfies MessageType,
    text,
    photoUrl: null,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, "sosMessages", id), { lastMessage: text, updatedAt: serverTimestamp() });
  await batch.commit();
}

export async function resolveIncident(id: string) {
  await updateDoc(doc(firebaseServices().db, "sosIncidents", id), {
    status: "RESOLVED" satisfies IncidentStatus,
    resolvedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await addItem(id, {
    text: "Marked resolved by the driver",
    photoUrl: null,
    senderRole: "SYSTEM",
    senderName: "VelozSOS",
    messageType: "system",
  });
}
