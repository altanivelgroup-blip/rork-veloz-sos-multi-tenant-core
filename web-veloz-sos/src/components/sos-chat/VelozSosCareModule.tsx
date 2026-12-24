import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { Camera, Check, Phone, Send, ShieldCheck, Truck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { confirmSafety, sendMessage, sendPhoto, type ChatItem, type IncidentDoc } from "@/lib/emergency";
import { firebaseServices } from "@/lib/firebase";

const QUICK = ["Flat tire", "Dead battery", "Out of fuel", "Locked out", "Need a tow", "I am not safe here"];
const STEPS = ["Signal Sent", "Ops Acknowledged", "Help Dispatched", "Resolved"] as const;
const TIMELINE_TYPES = new Set(["safety_checkin", "vendor_assigned", "system"]);

// A soft two-note confirmation, never a siren. Browsers may keep it silent until the
// motorist has interacted with the page, which activation already involved.
function playChime() {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.65);
    });
    void ctx.resume();
  } catch {
    // Sound is a nicety; the banner change is the real signal.
  }
}

function formatTime(value: unknown): string | null {
  if (value == null) return null;
  const maybe = value as { toDate?: () => Date; seconds?: number };
  const date = typeof maybe.toDate === "function" ? maybe.toDate() : typeof maybe.seconds === "number" ? new Date(maybe.seconds * 1000) : null;
  return date ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
}


// Stage 4 countdown: mounts fresh at 5, counts down, then resets the screen cleanly.
function ResolvedCountdown({ onReset }: { onReset: () => void }) {
  const [left, setLeft] = useState(5);
  useEffect(() => {
    const timer = setInterval(() => {
      setLeft((c) => {
        if (c <= 1) {
          clearInterval(timer);
          onReset();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [onReset]);
  return <p className="mt-2 text-xs text-slate-400">Returning to the start screen in {left}s…</p>;
}

export function VelozSosCareModule({
  incidentId,
  uid,
  incident,
  sent,
  slow,
  onReset,
  onRequestResolve,
}: {
  incidentId: string;
  uid: string;
  incident: IncidentDoc | null;
  sent: boolean;
  slow: boolean;
  onReset: () => void;
  onRequestResolve: () => void;
}) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [chatError, setChatError] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const prevStageRef = useRef<number | null>(null);

  const status = incident?.status ?? "ACTIVE";
  const acknowledged = status === "ACKNOWLEDGED" || incident?.acknowledgedAt != null;
  const dispatched = status === "DISPATCHED" || status === "VENDOR_ASSIGNED" || status === "EN_ROUTE" || Boolean(incident?.assignedVendorName);
  const resolvedStage = status === "RESOLVED";
  const stage = resolvedStage ? 4 : dispatched ? 3 : acknowledged ? 2 : 1;

  useEffect(() => {
    const q = query(collection(firebaseServices().db, "sosMessages", incidentId, "items"), orderBy("createdAt"));
    return onSnapshot(
      q,
      (snap) => {
        setChatError(false);
        setItems(
          snap.docs.map((d) => {
            const data = d.data() as Partial<ChatItem> & { imageUrl?: string | null };
            return {
              id: d.id,
              senderId: data.senderId ?? "",
              senderRole: data.senderRole ?? "SYSTEM",
              senderName: data.senderName ?? null,
              messageType: data.messageType ?? null,
              text: data.text ?? "",
              photoUrl: data.photoUrl ?? data.imageUrl ?? null,
            };
          }),
        );
      },
      () => setChatError(true),
    );
  }, [incidentId]);

  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [items.length]);

  // Chime once when HQ acknowledgement first arrives after activation.
  useEffect(() => {
    const prev = prevStageRef.current;
    prevStageRef.current = stage;
    if (prev !== null && prev < 2 && stage >= 2) playChime();
  }, [stage]);

  function submit(value: string) {
    const clean = value.trim();
    if (!clean) return;
    setText("");
    sendMessage(incidentId, clean).catch(() => toast.error("That did not send. Please try again."));
  }

  async function answerSafety(safe: boolean) {
    setSafetyBusy(true);
    try {
      await confirmSafety(incidentId, safe);
    } catch {
      toast.error("That did not save. Your coordinator may not have seen it — please try again.");
    } finally {
      setSafetyBusy(false);
      if (!safe) window.location.href = "tel:911";
    }
  }

  async function upload(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Photos must be under 10 MB.");
      return;
    }
    setBusy(true);
    try {
      await sendPhoto(incidentId, file);
    } catch {
      toast.error("That photo did not send. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const telemetry = incident?.telemetry ?? null;
  const resolvedAt = formatTime(incident?.resolvedAt);
  const showSafetyCard = stage >= 2 && stage < 4 && incident?.safetyConfirmed !== true && incident?.safetyStatus !== "NEEDS_POLICE";

  return (
    <section aria-label="Emergency care" className="flex flex-col gap-4">
      <ol className="flex items-start" aria-label="Progress">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = stage > n || (n === 1 && sent);
          const current = stage === n;
          return (
            <li key={label} className="flex flex-1 flex-col items-center gap-1 text-center last:flex-none">
              <span className="flex items-center">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-bold ${done || current ? "border-[#00E5FF] bg-[#2563EB] text-white" : "border-white/25 text-slate-400"}`}>
                  {done ? <Check size={16} /> : n}
                </span>
                {n < 4 && <span className={`h-0.5 w-8 sm:w-12 ${stage > n ? "bg-[#00E5FF]" : "bg-white/20"}`} />}
              </span>
              <span className={`text-[11px] leading-tight ${current || done ? "text-white" : "text-slate-400"}`}>{label}</span>
            </li>
          );
        })}
      </ol>

      {stage === 1 && (
        <div className="rounded-lg border border-[#00E5FF]/60 bg-[#2563EB]/15 p-4">
          <h2 className="font-extrabold text-[#00E5FF]">{sent ? "Emergency Signal Received" : "Sending your SOS…"}</h2>
          <p className="mt-1 text-sm text-slate-200">Stay inside your vehicle with your hazard lights on if safe. A live VelozSOS coordinator is reviewing your GPS location now.</p>
          {slow && <p className="mt-1 text-sm text-amber-300">Not sent yet — keep this page open. Call 911 if you are in danger.</p>}
        </div>
      )}
      {stage === 2 && (
        <div className="rounded-lg border border-teal-300/60 bg-teal-400/10 p-4">
          <h2 className="font-extrabold text-teal-300">Acknowledged by VelozSOS Command</h2>
          <p className="mt-1 text-sm text-slate-200">A live coordinator is actively monitoring your location and arranging assistance.</p>
          {incident?.acknowledgedByName && <p className="mt-1 text-sm text-teal-200">— {incident.acknowledgedByName}</p>}
        </div>
      )}

      {stage === 3 && incident?.assignedVendorName && (
        <div className="rounded-lg border-2 border-white bg-white p-4 text-[#0F172A]">
          <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#2563EB]"><Truck size={16} /> Help Is On The Way</p>
          <p className="mt-1 text-2xl font-extrabold">{incident.assignedVendorName}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#0F172A] px-3 py-1 text-xs font-bold text-white">{incident.assignedVendorType || "Roadside Assistance"}</span>
            <span className="font-bold text-[#2563EB]">{incident.assignedVendorEtaMinutes ? `${incident.assignedVendorEtaMinutes} min ETA` : "En route now"}</span>
          </div>
          {incident.assignedVendorPhone && (
            <a href={`tel:${incident.assignedVendorPhone}`} className="mt-3 flex items-center justify-center gap-2 rounded-md bg-[#15803D] py-3 font-bold text-white"><Phone size={18} /> Call Provider</a>
          )}
        </div>
      )}

      {stage === 4 && (
        <div className="rounded-lg border border-teal-300/60 bg-teal-400/10 p-4 text-center">
          <h2 className="text-xl font-extrabold text-teal-300">Incident Resolved — Safe Travels</h2>
          <p className="mt-2 text-sm text-slate-200">
            Incident <span className="font-mono">{incidentId.slice(0, 8)}</span>
            {incident?.assignedVendorName ? <> · Provider: {incident.assignedVendorName}</> : null}
            {resolvedAt ? <> · Resolved {resolvedAt}</> : null}
          </p>
          <button type="button" onClick={onReset} className="mt-3 rounded-md bg-[#2563EB] px-5 py-2.5 font-bold">Done / Return Now</button>
          <ResolvedCountdown onReset={onReset} />
        </div>
      )}

      {showSafetyCard && (
        <div className="rounded-lg border border-teal-300/50 bg-white/5 p-4">
          <p className="flex items-center gap-2 font-bold"><ShieldCheck className="text-teal-300" size={20} /> Are you currently in a safe location away from moving traffic?</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={safetyBusy} onClick={() => void answerSafety(true)} className="flex-1 rounded-md bg-emerald-600 py-3 font-bold disabled:opacity-60">Yes, I’m in a Safe Place</button>
            <button type="button" disabled={safetyBusy} onClick={() => void answerSafety(false)} className="flex-1 rounded-md bg-[#EF4444] py-3 font-bold disabled:opacity-60">No / Unsafe — Call 911</button>
          </div>
        </div>
      )}

      {telemetry && (telemetry.lat != null || telemetry.locationNote) && (
        <p className="rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-300">
          {telemetry.gpsVerified && telemetry.lat != null
            ? `GPS shared with your coordinator: ${telemetry.lat.toFixed(5)}, ${telemetry.lng?.toFixed(5)} (±${Math.round(telemetry.accuracy ?? 0)} m)${telemetry.stateCode ? ` · ${telemetry.stateCode}` : ""}`
            : `Location note shared: ${telemetry.locationNote ?? "no GPS fix"}`}
        </p>
      )}

      <div className="rounded-lg border border-white/15 bg-white/[0.03] p-3">
        <div className="max-h-[42dvh] space-y-2 overflow-y-auto pr-1" aria-label="Messages">
          {chatError && <p className="text-sm text-amber-300">Chat could not load. Call 911 if you need help now.</p>}
          {items.map((m) => {
            if (m.messageType && TIMELINE_TYPES.has(m.messageType)) {
              return <p key={m.id} className="mx-auto w-fit max-w-full rounded-full bg-white/10 px-3 py-1 text-center text-xs text-slate-200">{m.text}</p>;
            }
            if (m.senderRole === "SYSTEM" || m.senderRole === "DRIVER" && m.messageType === "system") {
              return <p key={m.id} className="text-center text-xs uppercase tracking-wide text-slate-400">{m.text}</p>;
            }
            const mine = m.senderId === uid;
            return (
              <div key={m.id} className={`w-fit max-w-[82%] rounded-md px-3 py-2 text-sm ${mine ? "ml-auto bg-[#2563EB]" : "bg-white/10"}`}>
                {!mine && (m.senderName || m.senderRole !== "MOTORIST") && <p className="mb-0.5 text-[11px] font-bold uppercase tracking-wide text-[#00E5FF]">{m.senderName ?? m.senderRole}</p>}
                {m.photoUrl && <a href={m.photoUrl} target="_blank" rel="noreferrer"><img src={m.photoUrl} alt="Shared photo" className="max-h-56 rounded" /></a>}
                {m.text}
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {stage < 4 && (
          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="mb-3 flex gap-2 overflow-x-auto">
              {QUICK.map((q) => (
                <button key={q} type="button" onClick={() => submit(q)} className="shrink-0 rounded-full border border-[#00E5FF]/50 px-3 py-1.5 text-sm text-[#00E5FF]">{q}</button>
              ))}
            </div>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
              <label className={`flex cursor-pointer items-center rounded-md border border-white/20 px-3 ${busy ? "opacity-50" : ""}`}>
                <Camera size={20} />
                <span className="sr-only">Send a photo</span>
                <input type="file" accept="image/*" className="sr-only" disabled={busy}
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
              </label>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" aria-label="Message" maxLength={1000}
                className="min-w-0 flex-1 rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm outline-none focus:border-[#00E5FF]" />
              <button type="submit" aria-label="Send" className="rounded-md bg-[#2563EB] px-4"><Send size={18} /></button>
            </form>
            <button type="button" onClick={onRequestResolve} className="mt-3 w-full rounded-md border border-white/25 py-2.5 text-sm font-semibold">Mark resolved</button>
          </div>
        )}
      </div>
    </section>
  );
}
