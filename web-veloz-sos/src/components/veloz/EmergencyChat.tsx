import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { Camera, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { sendMessage, sendPhoto, type ChatItem } from "@/lib/emergency";
import { firebaseServices } from "@/lib/firebase";

const QUICK = ["Flat tire", "Dead battery", "Out of fuel", "Locked out", "Need a tow", "I am not safe here"];

export function EmergencyChat({ incidentId, uid, closed, onClose }: { incidentId: string; uid: string; closed: boolean; onClose: () => void }) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(collection(firebaseServices().db, "sosMessages", incidentId, "items"), orderBy("createdAt"));
    return onSnapshot(
      q,
      (snap) => {
        setError("");
        setItems(snap.docs.map((d) => ({ ...(d.data() as Omit<ChatItem, "id">), id: d.id })));
      },
      () => setError("Chat could not load. If you need help now, call 911."),
    );
  }, [incidentId]);

  useEffect(() => endRef.current?.scrollIntoView({ block: "end" }), [items.length]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch {
      toast.error("That did not send. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function submit(value: string) {
    const clean = value.trim();
    if (!clean) return;
    setText("");
    // Firestore queues text while offline, so the input is not blocked on the server reply.
    sendMessage(incidentId, clean).catch(() => toast.error("That did not send. Please try again."));
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60" role="dialog" aria-modal="true" aria-label="Live SOS chat">
      <div className="mx-auto flex h-[85dvh] w-full max-w-xl flex-col rounded-t-xl border border-[#00E5FF]/40 bg-[#070D19] text-white">
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <h2 className="font-extrabold uppercase tracking-wide text-[#00E5FF]">Live SOS chat</h2>
          <button type="button" onClick={onClose} aria-label="Close chat" className="rounded-md p-2 hover:bg-white/10"><X size={20} /></button>
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {error && <p className="text-sm text-amber-300">{error}</p>}
          {items.map((m) =>
            m.senderRole === "SYSTEM" ? (
              <p key={m.id} className="text-center text-xs uppercase tracking-wide text-slate-400">{m.text}</p>
            ) : (
              <div key={m.id} className={`w-fit max-w-[80%] rounded-md px-3 py-2 text-sm ${m.senderId === uid ? "ml-auto bg-[#2563EB]" : "bg-white/10"}`}>
                {m.imageUrl && <a href={m.imageUrl} target="_blank" rel="noreferrer"><img src={m.imageUrl} alt="Shared photo" className="max-h-56 rounded" /></a>}
                {m.text}
              </div>
            ),
          )}
          <div ref={endRef} />
        </div>
        {!closed && (
          <div className="border-t border-white/10 p-3">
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
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (file.size > 10 * 1024 * 1024) { toast.error("Photos must be under 10 MB."); return; }
                    void run(() => sendPhoto(incidentId, file));
                  }} />
              </label>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" aria-label="Message" maxLength={1000}
                className="min-w-0 flex-1 rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm outline-none focus:border-[#00E5FF]" />
              <button type="submit" aria-label="Send" className="rounded-md bg-[#2563EB] px-4"><Send size={18} /></button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
