import { doc, onSnapshot } from "firebase/firestore";
import { MessageSquare, Siren } from "lucide-react";
import { useEffect, useState } from "react";
import { activateIncident, newIncidentId, resolveIncident, type Fix, type IncidentStatus } from "@/lib/emergency";
import { ensureUser, firebaseConfigured, firebaseServices } from "@/lib/firebase";
import { EmergencyChat } from "./EmergencyChat";

const KEY = "veloz-emergency-incident";
const LABEL: Record<IncidentStatus, string> = {
  ACTIVE: "SOS active — waiting for a responder",
  VENDOR_ASSIGNED: "Responder assigned",
  EN_ROUTE: "Responder en route",
  RESOLVED: "Resolved",
};

// Waits at most 8 seconds: a missing position never holds up the SOS.
function getFix(): Promise<Fix | null> {
  return new Promise((done) => {
    if (!navigator.geolocation) return done(null);
    const timer = setTimeout(() => done(null), 8000);
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        clearTimeout(timer);
        done({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, heading: c.heading, speed: c.speed });
      },
      () => {
        clearTimeout(timer);
        done(null);
      },
      { enableHighAccuracy: true, timeout: 7500 },
    );
  });
}

export function EmergencyCommand() {
  const [uid, setUid] = useState("");
  const [id, setId] = useState<string | null>(null);
  const [status, setStatus] = useState<IncidentStatus>("ACTIVE");
  const [sent, setSent] = useState(false);
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [chat, setChat] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!firebaseConfigured) return;
    const saved = localStorage.getItem(KEY);
    ensureUser()
      .then((u) => {
        setUid(u.uid);
        setId((current) => current ?? saved);
      })
      .catch(() => setError("Could not connect. If you need help now, call 911."));
  }, []);

  useEffect(() => {
    if (!id || !uid) return;
    return onSnapshot(
      doc(firebaseServices().db, "sosIncidents", id),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) {
          setStatus(snap.data().status as IncidentStatus);
          if (!snap.metadata.hasPendingWrites) setSent(true);
        } else if (!snap.metadata.fromCache) {
          // An earlier alert that never reached the server.
          reset();
        }
      },
      () => setError("Lost the connection to your alert. Call 911 if you are in danger."),
    );
  }, [id, uid]);

  useEffect(() => {
    if (!id || sent) return;
    const timer = setTimeout(() => setSlow(true), 15000);
    return () => clearTimeout(timer);
  }, [id, sent]);

  function reset() {
    localStorage.removeItem(KEY);
    setId(null);
    setSent(false);
    setSlow(false);
    setStatus("ACTIVE");
    setChat(false);
  }

  async function activate() {
    if (!firebaseConfigured) {
      setError("Emergency Command is not connected yet, so nothing was sent. Call 911 if you are in danger.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const u = await ensureUser();
      setUid(u.uid);
      const fix = await getFix();
      const next = newIncidentId();
      const write = activateIncident(next, fix, note.trim());
      localStorage.setItem(KEY, next);
      setId(next);
      write.catch(() => {
        reset();
        setError("Your SOS was NOT sent. Call 911 if you are in danger, then try again.");
      });
    } catch {
      setError("Your SOS was NOT sent. Call 911 if you are in danger, then try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resolve() {
    setConfirm(false);
    if (!id) return;
    try {
      await resolveIncident(id);
    } catch {
      setError("Could not mark this resolved. Please try again.");
    }
  }

  const resolved = status === "RESOLVED";

  return (
    <main className="min-h-dvh bg-[#070D19] text-white">
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-5 py-6">
        <header className="flex items-center gap-3">
          <img src="/icon.png" alt="" className="h-10 w-10 rounded-md object-cover" />
          <h1 className="text-xl font-extrabold uppercase tracking-wide">Veloz Emergency Command</h1>
        </header>

        {!firebaseConfigured && (
          <p className="rounded-md border border-amber-400/60 bg-amber-400/10 p-3 text-sm text-amber-200">Not connected yet. Alerts from this screen are not being sent.</p>
        )}
        {error && <p role="alert" className="rounded-md border border-[#EF4444] bg-[#EF4444]/10 p-3 text-sm">{error}</p>}

        {!id ? (
          <section className="flex flex-1 flex-col items-center justify-center gap-6">
            <button type="button" onClick={() => void activate()} disabled={busy}
              className="flex h-56 w-56 flex-col items-center justify-center gap-3 rounded-full bg-[#EF4444] px-6 text-center text-lg font-extrabold uppercase shadow-[0_0_60px_rgba(239,68,68,0.45)] transition active:scale-95 disabled:opacity-60">
              <Siren size={48} />
              {busy ? "Getting location…" : "Activate Emergency Command"}
            </button>
            <label className="w-full text-sm text-slate-300">
              Where are you? (optional, helps if GPS is off)
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Highway, direction, mile marker"
                className="mt-1 w-full rounded-md border border-white/20 bg-white/5 px-3 py-2 text-white outline-none focus:border-[#00E5FF]" />
            </label>
          </section>
        ) : (
          <section className="flex flex-1 flex-col justify-center gap-4">
            <div className={`rounded-lg border p-6 text-center ${resolved ? "border-white/20" : "border-[#00E5FF]/60"}`}>
              <p className="text-2xl font-extrabold text-[#00E5FF]">
                {sent ? (resolved ? "Resolved" : "Emergency Command Activated") : slow ? "Not sent yet" : "Sending your SOS…"}
              </p>
              <p className="mt-2 text-slate-300">{sent ? LABEL[status] : "Keep this page open. Call 911 if you are in danger."}</p>
            </div>
            {sent && (
              <button type="button" onClick={() => setChat(true)} className="flex items-center justify-center gap-2 rounded-md bg-[#2563EB] py-4 font-bold">
                <MessageSquare size={20} /> {resolved ? "View chat" : "Open live chat"}
              </button>
            )}
            {sent && !resolved && (
              <button type="button" onClick={() => setConfirm(true)} className="rounded-md border border-white/30 py-3 font-semibold">Mark resolved</button>
            )}
            {resolved && <button type="button" onClick={reset} className="rounded-md border border-white/30 py-3 font-semibold">Done</button>}
          </section>
        )}

        <a href="tel:911" className="rounded-md border-2 border-[#EF4444] py-3 text-center font-bold">📞 Call 911</a>
        <p className="text-center text-xs text-slate-400">Veloz SOS does not contact 911 for you.</p>
      </div>

      {chat && id && <EmergencyChat incidentId={id} uid={uid} closed={resolved} onClose={() => setChat(false)} />}

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-5" role="alertdialog" aria-modal="true" aria-label="Mark resolved">
          <div className="w-full max-w-sm rounded-lg border border-white/20 bg-[#0F172A] p-5">
            <h2 className="text-lg font-bold">Mark this SOS resolved?</h2>
            <p className="mt-1 text-sm text-slate-300">Only do this if you no longer need help.</p>
            <div className="mt-4 flex gap-3">
              <button type="button" onClick={() => setConfirm(false)} className="flex-1 rounded-md border border-white/30 py-2.5">Keep open</button>
              <button type="button" onClick={() => void resolve()} className="flex-1 rounded-md bg-[#2563EB] py-2.5 font-bold">Resolved</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
