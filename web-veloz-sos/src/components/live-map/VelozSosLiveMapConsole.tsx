import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { CheckCircle2, Phone, Send, Truck, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import "leaflet/dist/leaflet.css";
import { ensureUser, firebaseConfigured, firebaseServices } from "@/lib/firebase";
import { stateCodeAt } from "@/lib/state-code";
import { STATE_LIST, STATE_POLYGONS } from "@/components/veloz/statePolygons";
import type { ChatItem, IncidentDoc } from "@/lib/emergency";

type StyleKey = "HYBRID_SATELLITE_ROADS" | "TACTICAL_DARK_ROADS" | "DAYLIGHT_STREET_MAP";
type TierFilter = "ALL" | "PASSENGER" | "COMMERCIAL";

type SosIncident = { id: string; lat: number; lng: number; status: string; data: IncidentDoc & Record<string, unknown> };
type Vendor = { id: string; lat: number; lng: number; name: string; type: string; phone: string | null; tierClass: "passenger" | "commercial" | "unknown"; assigned: boolean };
type Patrol = { id: string; lat: number; lng: number; label: string; active: boolean };

const STYLES: { key: StyleKey; label: string }[] = [
  { key: "HYBRID_SATELLITE_ROADS", label: "Hybrid Satellite + Interstates" },
  { key: "TACTICAL_DARK_ROADS", label: "Tactical Dark" },
  { key: "DAYLIGHT_STREET_MAP", label: "Daylight Street" },
];

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : (v as number);
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}
function coordsOf(d: Record<string, unknown>): { lat: number; lng: number } | null {
  const loc = (d.location ?? d.position ?? d.geo) as Record<string, unknown> | undefined;
  const lat = num(d.lat ?? d.latitude ?? loc?.lat ?? loc?.latitude ?? loc?._lat);
  const lng = num(d.lng ?? d.lon ?? d.longitude ?? loc?.lng ?? loc?.lon ?? loc?.longitude ?? loc?._long);
  if (lat != null && lng != null) return { lat, lng };
  const arr = (d.coordinates ?? loc?.coordinates) as unknown;
  if (Array.isArray(arr) && arr.length >= 2) {
    const a = num(arr[0]), b = num(arr[1]);
    // GeoJSON order is [lng, lat]; a US range check keeps both conventions safe.
    if (a != null && b != null && Math.abs(a) <= 90 && Math.abs(b) > 90) return { lat: a, lng: b };
    if (a != null && b != null) return { lat: b, lng: a };
  }
  return null;
}
function str(d: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const v = d[k];
    if (typeof v === "string" && v.trim()) return v;
    if (Array.isArray(v) && typeof v[0] === "string" && v[0].trim()) return v[0];
  }
  return "";
}
function tierOf(d: Record<string, unknown>): Vendor["tierClass"] {
  const blob = [str(d, "serviceTier", "vehicleTier", "vehicle_tier", "tier", "type", "serviceType", "service_type"), ...(Array.isArray(d.services) ? (d.services as unknown[]).map(String) : []), ...(Array.isArray(d.serviceTypes) ? (d.serviceTypes as unknown[]).map(String) : [])].join(" ").toLowerCase();
  if (/commercial|truck|heavy|freight|fleet/.test(blob)) return "commercial";
  if (/passenger|light|consumer|auto|car\b/.test(blob)) return "passenger";
  return "unknown";
}
function haversineMiles(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
function polygonBounds(code: string): [[number, number], [number, number]] | null {
  const rings = STATE_POLYGONS[code];
  if (!rings) return null;
  let mnLa = Infinity, mnLo = Infinity, mxLa = -Infinity, mxLo = -Infinity;
  for (const ring of rings) for (const [la, lo] of ring) { mnLa = Math.min(mnLa, la); mxLa = Math.max(mxLa, la); mnLo = Math.min(mnLo, lo); mxLo = Math.max(mxLo, lo); }
  return Number.isFinite(mnLa) ? [[mnLa, mnLo], [mxLa, mxLo]] : null;
}
function isDenied(e: unknown) {
  return String((e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? e).includes("permission-denied");
}

export function VelozSosLiveMapConsole() {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<{ fitBounds: (b: unknown, o?: unknown) => void; remove: () => void } | null>(null);
  const tilesRef = useRef<{ remove: () => void } | null>(null);
  const pinsRef = useRef<{ clearLayers: () => void; addLayer: (m: unknown) => void } | null>(null);
  const LRef = useRef<typeof import("leaflet") | null>(null);
  const wheelGuardRef = useRef<{ el: HTMLElement; fn: (e: WheelEvent) => void } | null>(null);

  const [uid, setUid] = useState("");
  const [operator, setOperator] = useState(false);
  const [operatorName, setOperatorName] = useState("Central Ops");
  const [styleKey, setStyleKey] = useState<StyleKey>("HYBRID_SATELLITE_ROADS");
  const [stateSel, setStateSel] = useState("ALL");
  const [tierFilter, setTierFilter] = useState<TierFilter>("ALL");
  const [show, setShow] = useState({ sos: true, vendors: true, patrols: true });
  const [incidents, setIncidents] = useState<SosIncident[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [patrols, setPatrols] = useState<Patrol[]>([]);
  const [feedError, setFeedError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<IncidentDoc | null>(null);
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  // Firebase session + operator-claim check. This app signs in with Supabase, so the
  // Firebase session here is anonymous unless an operator was already signed in.
  useEffect(() => {
    if (!firebaseConfigured) return;
    let cancelled = false;
    void (async () => {
      try {
        const user = await ensureUser();
        const token = await user.getIdTokenResult();
        if (cancelled) return;
        setUid(user.uid);
        const isOp = token.claims.isCentralEmergencyOps === true || token.claims.isPilotOwner === true || token.claims.isSuperAdmin === true;
        setOperator(isOp);
        const name = typeof token.claims.name === "string" ? token.claims.name : user.displayName ?? user.email ?? "Central Ops";
        setOperatorName(name);
      } catch {
        if (!cancelled) setFeedError("Could not start a Firebase session. Live feeds are unavailable.");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Live SOS incidents (client-filtered to unresolved with coordinates).
  useEffect(() => {
    if (!firebaseConfigured || !uid) return;
    const unsub = onSnapshot(
      query(collection(firebaseServices().db, "sosIncidents"), limit(500)),
      (snap) => {
        setFeedError("");
        setIncidents(snap.docs.flatMap((d) => {
          const data = d.data() as SosIncident["data"];
          const tel = (data.telemetry ?? {}) as Record<string, unknown>;
          const c = coordsOf({ ...tel, ...data });
          const status = String(data.status ?? "ACTIVE");
          return c && status !== "RESOLVED" ? [{ id: d.id, lat: c.lat, lng: c.lng, status, data }] : [];
        }));
      },
      (e) => setFeedError(isDenied(e) ? "Live SOS feed blocked by veloz-os rules — a central-ops Firebase session (isCentralEmergencyOps claim) is required to read sosIncidents." : "Live SOS feed could not load."),
    );
    return unsub;
  }, [uid]);

  // Approved vendors: preferred query (approved == true), graceful fallback to a scan.
  useEffect(() => {
    if (!firebaseConfigured || !uid) return;
    const parse = (docs: { id: string; data: () => Record<string, unknown> }[]) =>
      docs.flatMap((d) => {
        const data = d.data();
        const c = coordsOf(data);
        if (!c) return [];
        const st = str(data, "status", "approvalStatus").toLowerCase();
        if (!(data.approved === true || st === "approved")) return [];
        return [{
          id: d.id, lat: c.lat, lng: c.lng,
          name: str(data, "companyName", "company_name", "name", "businessName") || "Approved vendor",
          type: str(data, "serviceType", "service_type", "type", "vehicleTier", "serviceTier") || "Roadside Assistance",
          phone: str(data, "dispatchPhone", "phone", "phoneNumber") || null,
          tierClass: tierOf(data),
          assigned: Boolean(data.assignedIncidentId) || st === "dispatched" || st === "assigned",
        }];
      });
    let unsub = onSnapshot(
      query(collection(firebaseServices().db, "vendors"), where("approved", "==", true), limit(1000)),
      (snap) => setVendors(parse(snap.docs)),
      () => {
        unsub = onSnapshot(
          query(collection(firebaseServices().db, "vendors"), limit(1000)),
          (snap) => setVendors(parse(snap.docs)),
          () => setVendors([]),
        );
      },
    );
    return () => unsub();
  }, [uid]);

  // Patrol units: empty or unreadable collection simply means zero pins.
  useEffect(() => {
    if (!firebaseConfigured || !uid) return;
    return onSnapshot(
      query(collection(firebaseServices().db, "patrolUnits"), limit(500)),
      (snap) => setPatrols(snap.docs.flatMap((d) => {
        const data = d.data() as Record<string, unknown>;
        const c = coordsOf(data);
        if (!c) return [];
        const st = str(data, "status").toLowerCase();
        return [{ id: d.id, lat: c.lat, lng: c.lng, label: str(data, "unitName", "name", "label", "callSign") || "Patrol unit", active: !/inactive|off|out_of_service/.test(st) }];
      })),
      () => setPatrols([]),
    );
  }, [uid]);

  const visibleIncidents = useMemo(() => (stateSel === "ALL" ? incidents : incidents.filter((i) => {
    const tel = (i.data.telemetry ?? {}) as { stateCode?: string | null };
    return tel.stateCode === stateSel || stateCodeAt(i.lat, i.lng) === stateSel;
  })), [incidents, stateSel]);
  const visibleVendors = useMemo(() => vendors.filter((v) =>
    (tierFilter === "ALL" || v.tierClass === "unknown" || v.tierClass === tierFilter.toLowerCase()) &&
    (stateSel === "ALL" || stateCodeAt(v.lat, v.lng) === stateSel),
  ), [vendors, tierFilter, stateSel]);
  const visiblePatrols = useMemo(() => (stateSel === "ALL" ? patrols : patrols.filter((p) => stateCodeAt(p.lat, p.lng) === stateSel)), [patrols, stateSel]);

  // Map init (Leaflet loaded client-side only).
  useEffect(() => {
    if (!firebaseConfigured) return;
    let cancelled = false;
    void (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapEl.current || mapRef.current) return;
      LRef.current = L as typeof import("leaflet");
      const map = L.map(mapEl.current, { worldCopyJump: true, scrollWheelZoom: true }).setView([39.5, -98.35], 4);
      mapRef.current = map as never;
      // Wheel/trackpad over the canvas zooms the map and never scrolls the page behind it.
      const wheelGuard = (e: WheelEvent) => { e.preventDefault(); };
      map.getContainer().addEventListener("wheel", wheelGuard, { passive: false });
      wheelGuardRef.current = { el: map.getContainer(), fn: wheelGuard };
    })();
    return () => { cancelled = true; if (wheelGuardRef.current) { wheelGuardRef.current.el.removeEventListener("wheel", wheelGuardRef.current.fn); wheelGuardRef.current = null; } mapRef.current?.remove(); mapRef.current = null; tilesRef.current = null; pinsRef.current = null; };
  }, []);

  // Tile preset layers.
  useEffect(() => {
    const L = LRef.current; const map = mapRef.current;
    if (!L || !map) return;
    tilesRef.current?.remove();
    const group = L.layerGroup();
    const add = (url: string, opts: Record<string, unknown>) => L.tileLayer(url, opts).addTo(group);
    if (styleKey === "HYBRID_SATELLITE_ROADS") {
      add("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { attribution: "Esri World Imagery" });
      add("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}", {});
      add("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {});
    } else if (styleKey === "TACTICAL_DARK_ROADS") {
      add("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { attribution: "© OpenStreetMap contributors © CARTO", subdomains: "abcd" });
    } else {
      add("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", { attribution: "© OpenStreetMap contributors © CARTO", subdomains: "abcd" });
    }
    group.addTo(map as never);
    tilesRef.current = group as never;
  }, [styleKey, uid]);

  // Pins.
  useEffect(() => {
    const L = LRef.current; const map = mapRef.current;
    if (!L || !map) return;
    if (!pinsRef.current) pinsRef.current = L.layerGroup().addTo(map as never) as never;
    const layer = pinsRef.current;
    layer.clearLayers();
    const beacon = (cls: string, pulse: boolean, badge: string) => L.divIcon({
      className: "", iconSize: [44, 44], iconAnchor: [22, 22],
      html: `<div class="veloz-beacon ${cls}">${pulse ? '<span class="veloz-ring"></span><span class="veloz-ring r2"></span>' : ""}<span class="veloz-core"></span>${badge ? `<span class="veloz-badge">${badge}</span>` : ""}</div>`,
    });
    if (show.sos) for (const i of visibleIncidents) {
      L.marker([i.lat, i.lng], { icon: beacon("veloz-beacon-sos", true, "SOS") }).addTo(layer as never).on("click", () => setSelectedId(i.id));
    }
    if (show.vendors) for (const v of visibleVendors) {
      L.marker([v.lat, v.lng], { icon: beacon(v.tierClass === "commercial" ? "veloz-beacon-vendor-cyan" : "veloz-beacon-vendor", v.assigned, "") })
        .addTo(layer as never).bindTooltip(`${v.name} — ${v.type}`);
    }
    if (show.patrols) for (const p of visiblePatrols) {
      const icon = L.divIcon({ className: "", iconSize: [44, 44], iconAnchor: [22, 22], html: `<div class="veloz-beacon veloz-beacon-patrol">${p.active ? '<span class="veloz-ring"></span>' : ""}<span class="veloz-p">P</span></div>` });
      L.marker([p.lat, p.lng], { icon }).addTo(layer as never).bindTooltip(p.label);
    }
  }, [visibleIncidents, visibleVendors, visiblePatrols, show]);

  function flyToState(code: string) {
    setStateSel(code);
    const map = mapRef.current;
    if (!map) return;
    if (code === "ALL") map.fitBounds([[24.5, -124.5], [49.5, -66.5]] as never, { padding: [20, 20] });
    else {
      const b = polygonBounds(code);
      if (b) map.fitBounds(b as never, { padding: [20, 20] });
    }
  }

  // Selected incident + its chat.
  useEffect(() => {
    if (!selectedId || !uid) return;
    const unsubDoc = onSnapshot(doc(firebaseServices().db, "sosIncidents", selectedId), (s) => setSelected(s.exists() ? (s.data() as IncidentDoc) : null), () => setSelected(null));
    const unsubChat = onSnapshot(
      query(collection(firebaseServices().db, "sosMessages", selectedId, "items"), orderBy("createdAt")),
      (snap) => setChat(snap.docs.map((d) => {
        const data = d.data() as Partial<ChatItem> & { imageUrl?: string | null };
        return { id: d.id, senderId: data.senderId ?? "", senderRole: data.senderRole ?? "SYSTEM", senderName: data.senderName ?? null, messageType: data.messageType ?? null, text: data.text ?? "", photoUrl: data.photoUrl ?? data.imageUrl ?? null };
      })),
      () => setChat([]),
    );
    return () => { unsubDoc(); unsubChat(); };
  }, [selectedId, uid]);

  async function postSystem(id: string, db: ReturnType<typeof firebaseServices>["db"], textMsg: string, messageType: "system" | "vendor_assigned") {
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "sosMessages", id, "items")), {
      senderId: uid, senderRole: "CENTRAL_OPS", senderName: operatorName, messageType,
      text: textMsg, photoUrl: null, createdAt: serverTimestamp(),
    });
    batch.update(doc(db, "sosMessages", id), { lastMessage: textMsg, updatedAt: serverTimestamp() });
    await batch.commit();
  }

  async function runAction(fn: () => Promise<void>) {
    if (!operator) {
      toast.error("Operator access required: this Firebase session has no central-ops claim, so veloz-os rules will reject writes.");
      return;
    }
    setBusy(true);
    try { await fn(); }
    catch (e) { toast.error(isDenied(e) ? "Veloz-os rules rejected that write for this session." : "That did not save. Please try again."); }
    finally { setBusy(false); }
  }

  function acknowledge() {
    if (!selectedId) return;
    void runAction(async () => {
      const { db } = firebaseServices();
      await updateDoc(doc(db, "sosIncidents", selectedId), {
        status: "ACKNOWLEDGED", acknowledgedAt: serverTimestamp(), acknowledgedByName: operatorName, updatedAt: serverTimestamp(),
      });
      await postSystem(selectedId, db, "Acknowledged by VelozSOS Command — a live coordinator is monitoring your location.", "system");
    });
  }

  function assignNearest() {
    if (!selectedId || !selected) return;
    const tel = (selected.telemetry ?? {}) as { lat?: number | null; lng?: number | null };
    if (tel.lat == null || tel.lng == null) { toast.error("This incident has no GPS coordinates to match a vendor against."); return; }
    const pool = visibleVendors.filter((v) => !(((incidents.find((i) => i.id === selectedId)?.data.serviceTier as string | undefined) ?? "PASSENGER") === "PASSENGER" && v.tierClass === "commercial"));
    if (!pool.length) { toast.error("No approved vendor with a mappable location is available to assign."); return; }
    const nearest = pool.map((v) => ({ v, miles: haversineMiles(tel.lat!, tel.lng!, v.lat, v.lng) })).sort((a, b) => a.miles - b.miles)[0]!;
    const eta = Math.min(120, Math.max(5, Math.round((nearest.miles / 30) * 60)));
    void runAction(async () => {
      const { db } = firebaseServices();
      await updateDoc(doc(db, "sosIncidents", selectedId), {
        status: "DISPATCHED",
        assignedVendorId: nearest.v.id, assignedVendorName: nearest.v.name,
        assignedVendorType: nearest.v.type || "Roadside Assistance",
        assignedVendorPhone: nearest.v.phone, assignedVendorEtaMinutes: eta,
        updatedAt: serverTimestamp(),
      });
      await postSystem(selectedId, db, `Help dispatched: ${nearest.v.name} — ${eta} min ETA`, "vendor_assigned");
    });
  }

  function markResolved() {
    if (!selectedId) return;
    void runAction(async () => {
      const { db } = firebaseServices();
      await updateDoc(doc(db, "sosIncidents", selectedId), { status: "RESOLVED", resolvedAt: serverTimestamp(), updatedAt: serverTimestamp() });
      await postSystem(selectedId, db, "Incident resolved by VelozSOS Command.", "system");
    });
  }

  function sendChat() {
    const clean = draft.trim();
    if (!clean || !selectedId) return;
    setDraft("");
    void runAction(async () => {
      const { db } = firebaseServices();
      const batch = writeBatch(db);
      batch.set(doc(collection(db, "sosMessages", selectedId, "items")), {
        senderId: uid, senderRole: "CENTRAL_OPS", senderName: operatorName, messageType: "text",
        text: clean, photoUrl: null, createdAt: serverTimestamp(),
      });
      batch.update(doc(db, "sosMessages", selectedId), { lastMessage: clean, updatedAt: serverTimestamp() });
      await batch.commit();
    });
  }

  const selStatus = String(selected?.status ?? "");

  return (
    <main className="min-h-dvh bg-[#070D19] text-white">
      <div className="mx-auto max-w-7xl px-4 py-5">
        <header className="mb-4 flex flex-wrap items-center gap-3">
          <img src="/icon.png" alt="" className="h-10 w-10 rounded-md object-cover" />
          <div>
            <h1 className="text-xl font-extrabold uppercase tracking-wide">VelozSOS Live Map — Dispatch Console</h1>
            <p className="text-xs text-slate-400">
              Firebase session: {uid ? uid.slice(0, 8) + "…" : "starting…"} · {operator ? <span className="font-bold text-emerald-300">Central Ops operator</span> : <span className="text-amber-300">not an operator session (no central-ops claim)</span>}
            </p>
          </div>
          <label className="ml-auto text-sm text-slate-300">
            State / Region
            <select value={stateSel} onChange={(e) => flyToState(e.target.value)} className="ml-2 rounded-md border border-white/20 bg-[#0F172A] px-3 py-2 text-white" aria-label="State or region">
              <option value="ALL">All 48 Contiguous States</option>
              {STATE_LIST.map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name}</option>)}
            </select>
          </label>
        </header>

        {!firebaseConfigured && <p className="mb-3 rounded-md border border-amber-400/60 bg-amber-400/10 p-3 text-sm text-amber-200">Firebase is not configured, so the live feeds are unavailable.</p>}
        {feedError && <p role="alert" className="mb-3 rounded-md border border-[#EF4444]/70 bg-[#EF4444]/10 p-3 text-sm">{feedError}</p>}
        {!operator && firebaseConfigured && <p className="mb-3 rounded-md border border-white/15 bg-white/5 p-3 text-sm text-slate-300">Operator controls are read-only in this session. Sign in with a Firebase central-ops account (carrying the claim your deployed veloz-os rules check) to acknowledge, assign, chat, and resolve.</p>}

        <section className="relative overflow-hidden rounded-lg border border-white/15" aria-label="Live map">
          <div ref={mapEl} className="h-[68dvh] w-full bg-[#0B1220]" />
          <div className="absolute right-3 top-3 z-[500] w-64 rounded-lg border border-white/20 bg-[#0F172A]/95 p-3 text-slate-100 shadow-xl">
            <p className="text-xs font-extrabold uppercase tracking-wide text-slate-300">Layers</p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Map style">
              {STYLES.map((s) => (
                <button key={s.key} type="button" onClick={() => setStyleKey(s.key)} aria-pressed={styleKey === s.key}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${styleKey === s.key ? "bg-[#2563EB] text-white" : "border border-white/25"}`}>{s.label}</button>
              ))}
            </div>
            <div className="mt-3 space-y-1 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={show.sos} onChange={(e) => setShow((v) => ({ ...v, sos: e.target.checked }))} /> Active SOS ({incidents.length})</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={show.vendors} onChange={(e) => setShow((v) => ({ ...v, vendors: e.target.checked }))} /> Approved Vendors ({vendors.length})</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={show.patrols} onChange={(e) => setShow((v) => ({ ...v, patrols: e.target.checked }))} /> Patrol Units ({patrols.length})</label>
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-wide text-slate-300">Vendor network</p>
            <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Vendor tier filter">
              {(["ALL", "PASSENGER", "COMMERCIAL"] as TierFilter[]).map((t) => (
                <button key={t} type="button" onClick={() => setTierFilter(t)} aria-pressed={tierFilter === t}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${tierFilter === t ? "bg-emerald-600 text-white" : "border border-white/25"}`}>{t === "ALL" ? "All" : t === "PASSENGER" ? "Passenger" : "Commercial"}</button>
              ))}
            </div>
          </div>
        </section>
        <p className="mt-2 text-xs text-slate-400">Click a pulsing red SOS pin to open the dispatch drawer. Vendor counts reflect approved vendors with mappable locations currently loaded.</p>
      </div>

      {selectedId && (
        <div className="fixed inset-0 z-[1000] flex justify-end bg-black/60" role="dialog" aria-modal="true" aria-label="Dispatch and response workflow">
          <aside className="flex h-full w-full max-w-md flex-col border-l border-white/20 bg-[#0B1220]">
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <h2 className="font-extrabold uppercase tracking-wide text-[#00E5FF]">Dispatch Workflow</h2>
              <button type="button" onClick={() => setSelectedId(null)} aria-label="Close drawer" className="rounded-md p-2 hover:bg-white/10"><X size={20} /></button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <p className="text-sm text-slate-300">Incident <span className="font-mono">{selectedId.slice(0, 8)}</span> · Status <span className="font-bold text-white">{selStatus || "…"}</span>
                {selected?.assignedVendorName ? <> · {selected.assignedVendorName}{selected.assignedVendorEtaMinutes ? ` · ${selected.assignedVendorEtaMinutes} min ETA` : ""}</> : null}
                {selected?.safetyStatus ? <> · Safety: {selected.safetyStatus}</> : null}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={busy || !operator} onClick={acknowledge} className="rounded-md bg-teal-600 py-2.5 text-sm font-bold disabled:opacity-50">1. Acknowledge</button>
                <button type="button" disabled={busy || !operator} onClick={assignNearest} className="flex items-center justify-center gap-1 rounded-md bg-[#2563EB] py-2.5 text-sm font-bold disabled:opacity-50"><Truck size={16} /> 2. Assign Nearest Vendor</button>
                <button type="button" disabled={busy || !operator} onClick={markResolved} className="rounded-md border border-white/30 py-2.5 text-sm font-bold disabled:opacity-50">4. Mark Resolved</button>
                {selected?.assignedVendorPhone && <a href={`tel:${selected.assignedVendorPhone}`} className="flex items-center justify-center gap-1 rounded-md bg-emerald-700 py-2.5 text-sm font-bold"><Phone size={16} /> Call Provider</a>}
              </div>
              {!operator && <p className="text-xs text-amber-300">Controls unlock for a Firebase central-ops session.</p>}
              <div>
                <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-300">3. Live chat</h3>
                <div className="max-h-64 space-y-2 overflow-y-auto rounded-md border border-white/10 bg-white/[0.03] p-3">
                  {chat.map((m) => {
                    if (m.messageType === "system" || m.messageType === "vendor_assigned" || m.messageType === "safety_checkin") {
                      return <p key={m.id} className="mx-auto w-fit max-w-full rounded-full bg-white/10 px-3 py-1 text-center text-xs">{m.text}</p>;
                    }
                    const mine = m.senderRole === "CENTRAL_OPS";
                    return (
                      <div key={m.id} className={`w-fit max-w-[85%] rounded-md px-3 py-2 text-sm ${mine ? "ml-auto bg-[#2563EB]" : "bg-white/10"}`}>
                        <p className="mb-0.5 text-[11px] font-bold uppercase tracking-wide text-[#00E5FF]">{m.senderName ?? m.senderRole}</p>
                        {m.photoUrl && <a href={m.photoUrl} target="_blank" rel="noreferrer"><img src={m.photoUrl} alt="Shared photo" className="max-h-44 rounded" /></a>}
                        {m.text}
                      </div>
                    );
                  })}
                  {!chat.length && <p className="text-sm text-slate-400">No messages yet.</p>}
                </div>
                <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); sendChat(); }}>
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Message as Central Ops" aria-label="Operator message" maxLength={1000} className="min-w-0 flex-1 rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm outline-none focus:border-[#00E5FF]" />
                  <button type="submit" aria-label="Send" className="rounded-md bg-[#2563EB] px-4"><Send size={18} /></button>
                </form>
              </div>
              <p className="flex items-center gap-2 text-xs text-slate-400"><CheckCircle2 size={14} /> Acknowledgements trigger the motorist’s safety check-in on their screen automatically.</p>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
