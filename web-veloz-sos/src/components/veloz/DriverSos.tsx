import { useCallback, useEffect, useRef, useState } from "react";
import { sosData, type Profile } from "@/lib/sos-data";
import { INCIDENT_FLOW, ISSUES, PASSENGER_SERVICES, STATUS_LABEL } from "@/lib/veloz-utils";
import { Badge, Btn, Call911, Card, HeaderBar } from "./ui";
import { IncidentChat } from "./IncidentChat";

type Fix={lat:number;lng:number;accuracy:number;heading:number|null;speed:number|null;at:string};
type QueueItem={client_id:string;payload:any;created_at:string};
const QKEY="veloz-sos-queue";

function loadQ():QueueItem[]{ try{ return JSON.parse(localStorage.getItem(QKEY)||"[]"); }catch{ return []; } }
function saveQ(q:QueueItem[]){ localStorage.setItem(QKEY,JSON.stringify(q)); }

export function DriverSos({profile,onSignOut,guest}:{profile:Profile;onSignOut:()=>void;guest?:boolean}){
  const isGuest=!!guest||!profile.id;
  const driverTier = profile.role==="commercial_driver"?"commercial":profile.role==="consumer_driver"?"consumer":profile.patrol_unit_id?"gov_patrol":"commercial";
  const issueOptions = driverTier==="consumer"?PASSENGER_SERVICES:ISSUES;
  const [guestPhone,setGuestPhone]=useState(()=>{ try{ return localStorage.getItem("veloz-guest-phone")||""; }catch{ return ""; } });
  const [phase,setPhase]=useState<"guestphone"|"ready"|"countdown"|"capturing"|"sending"|"queued"|"manual"|"issue"|"tracker">(isGuest&&!guestPhone&&!loadQ().length?"guestphone":"ready");
  const [count,setCount]=useState(3); const [fix,setFix]=useState<Fix|null>(null);
  const [incident,setIncident]=useState<any>(null); const [vendor,setVendor]=useState<any>(null);
  const [msg,setMsg]=useState(""); const [manual,setManual]=useState({highway:"",mile:""});
  const watchRef=useRef<number|null>(null); const timerRef=useRef<any>(null); const bestRef=useRef<Fix|null>(null);
  const [queuedCount,setQueuedCount]=useState(loadQ().length);

  const fetchState=useCallback(async(incId:string,clientId?:string)=>{
    if(isGuest){if(!clientId)return;try{const r=await fetch("/api/guest-sos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"status",clientId})});const j=await r.json();if(r.ok&&j.incident){setIncident(j.incident);setVendor(j.vendor);setPhase(j.incident.status==="sos_received"&&!j.incident.issue_type?"issue":"tracker");}}catch{}return;}
    const {data}=await sosData.from("incidents").select("*").eq("id",incId).maybeSingle(); if(!data) return;
    setIncident(data);
    if(data.assigned_vendor_id){ const {data:v}=await sosData.from("vendors").select("*").eq("id",data.assigned_vendor_id).maybeSingle(); setVendor(v); }
    if(data.status==="sos_received"&&!data.issue_type) setPhase("issue"); else setPhase("tracker");
  },[isGuest]);

  useEffect(()=>{ (async()=>{
    if(isGuest){ if(loadQ().length) setPhase("queued"); return; }
    const {data}=await sosData.from("incidents").select("*").eq("driver_id",profile.id).neq("status","cleared").order("created_at",{ascending:false}).limit(1).maybeSingle();
    if(data){ setIncident(data); fetchState(data.id); }
    else if(loadQ().length) setPhase("queued");
  })(); },[profile.id,fetchState]);

  useEffect(()=>{ const t=setInterval(()=>{ if(incident&&incident.status!=="cleared") fetchState(incident.id,incident.client_id); },8000); return ()=>clearInterval(t); },[incident?.id,fetchState]);

  const flushQueue=useCallback(async()=>{
    const q=loadQ(); if(!q.length) return;
    for(const item of [...q]){
      if(item.payload.guest){
        try{ const r=await fetch("/api/guest-sos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(item.payload)}); const j:any=await r.json();
          if(r.ok&&j.incident){ saveQ(loadQ().filter(x=>x.client_id!==item.client_id)); setQueuedCount(loadQ().length); setIncident(j.incident); } }catch{}
        continue;
      }
      const {data,error}=await sosData.from("incidents").upsert(item.payload,{onConflict:"client_id"}).select("*").single();
      if(!error&&data){ saveQ(loadQ().filter(x=>x.client_id!==item.client_id)); setQueuedCount(loadQ().length); setIncident(data); }
    }
  },[]);
  useEffect(()=>{ const on=()=>flushQueue(); window.addEventListener("online",on); flushQueue(); const t=setInterval(flushQueue,15000); return ()=>{window.removeEventListener("online",on); clearInterval(t);} },[flushQueue]);

  function stopCapture(){ if(watchRef.current!=null&&navigator.geolocation) navigator.geolocation.clearWatch(watchRef.current); if(timerRef.current) clearTimeout(timerRef.current); }

  async function sendWith(best:Fix|null,manualData?:{highway:string;mile:string}){
    setPhase("sending"); setMsg("Sending your SOS…");
    const client_id=crypto.randomUUID();
    const payload:any={ client_id, tenant_id:profile.tenant_id, driver_id:profile.id||null, driver_name:isGuest?"Guest driver":(profile.display_name||profile.email), driver_phone:profile.phone||guestPhone||"",
      driver_tier:driverTier, dispatch_fee_amount: driverTier==="commercial"?150:driverTier==="consumer"?45:null, has_trailer:profile.has_trailer_default??null,
      lat:best?.lat??null, lng:best?.lng??null, accuracy_m:best?.accuracy??null, heading_deg:best?.heading, speed_mps:best?.speed,
      captured_at:best?.at??new Date().toISOString(), gps_verified:!!best, highway:manualData?.highway||null, milepost:manualData?.mile||null, status:"sos_received" };
    if(isGuest){
      payload.guest=true; payload.phone=guestPhone;
      try{ const r=await fetch("/api/guest-sos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}); const j:any=await r.json();
        if(r.ok&&j.incident){ setIncident(j.incident); setPhase("issue"); setMsg("SOS received. Tell us what you need — you can change it until help is dispatched."); return; }
        throw new Error(j.error||"Guest SOS failed");
      }catch{
        const q=loadQ(); if(!q.some(x=>x.client_id===client_id)){ q.push({client_id,payload,created_at:new Date().toISOString()}); saveQ(q); }
        setQueuedCount(loadQ().length); setIncident({client_id,...payload}); setPhase("queued");
        setMsg("Not sent yet — saved on this phone. Keep this page open; it will retry automatically."); return;
      }
    }
    const {data,error}=await sosData.from("incidents").upsert(payload,{onConflict:"client_id"}).select("*").single();
    if(error||!data){
      const q=loadQ(); if(!q.some(x=>x.client_id===client_id)){ q.push({client_id,payload,created_at:new Date().toISOString()}); saveQ(q); }
      setQueuedCount(loadQ().length); setIncident({client_id,...payload}); setPhase("queued");
      setMsg("Not sent yet — saved on this phone. Keep this page open; it will retry automatically.");
      return;
    }
    setIncident(data); setPhase("issue"); setMsg("SOS received. Tell us what you need — you can change it until help is dispatched.");
  }

  function startSos(){
    setPhase("countdown"); setCount(3); setFix(null); bestRef.current=null;
    // GPS starts at the tap so the countdown does not waste time
    if(navigator.geolocation){
      watchRef.current=navigator.geolocation.watchPosition(p=>{
        const f:Fix={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,heading:p.coords.heading,speed:p.coords.speed,at:new Date().toISOString()};
        if(!bestRef.current||f.accuracy<bestRef.current.accuracy){ bestRef.current=f; setFix(f); }
      },()=>{}, {enableHighAccuracy:true, maximumAge:0});
    }
    let c=3;
    const iv=setInterval(()=>{ c-=1; setCount(c);
      if(c<=0){ clearInterval(iv); setPhase("capturing");
        // send best available by 12s; if a fix already arrived, send sooner
        timerRef.current=setTimeout(()=>{ stopCapture(); const b=bestRef.current; if(b) sendWith(b); else setPhase("manual"); }, bestRef.current?4000:12000);
        if(bestRef.current){ /* keep refining briefly via watcher until timeout fires */ }
      }
    },1000);
    (window as any).__sosIv=iv;
  }
  function cancelSos(){ clearInterval((window as any).__sosIv); stopCapture(); setPhase("ready"); setMsg("Cancelled — nothing was sent."); }

  async function pickIssue(issue:string,trailer?:boolean){
    const upd:any={issue_type:issue}; if(trailer!=null) upd.has_trailer=trailer;
    if(isGuest&&incident?.id){
      try{ const r=await fetch("/api/guest-sos",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"update",clientId:incident.client_id,...upd})}); const j:any=await r.json(); if(j.incident) setIncident(j.incident); }catch{}
      setPhase("tracker"); return;
    }
    if(isGuest&&incident?.client_id){
      const q=loadQ().map(x=>x.client_id===incident.client_id?{...x,payload:{...x.payload,...upd}}:x); saveQ(q); setIncident({...incident,...upd}); flushQueue(); setPhase("tracker"); return;
    }
    if(incident?.id){ const {data}=await sosData.from("incidents").update(upd).eq("id",incident.id).select("*").single(); if(data) setIncident(data);
      // kick automatic dispatch (texts only if Twilio connected; otherwise shown for manual calling)
      fetch("/api/dispatch-run",{method:"POST",headers:{Authorization:`Bearer ${(await sosData.auth.getSession()).data.session?.access_token||""}`,"Content-Type":"application/json"},body:JSON.stringify({incidentId:incident.id})}).then(r=>r.json()).then(()=>fetchState(incident.id)).catch(()=>{});
    } else if(incident?.client_id){
      const q=loadQ().map(x=>x.client_id===incident.client_id?{...x,payload:{...x.payload,...upd}}:x); saveQ(q); setIncident({...incident,...upd}); flushQueue();
    }
    setPhase("tracker");
  }

  const stepIdx=incident?INCIDENT_FLOW.indexOf(incident.status):0;
  return <div className="min-h-screen bg-[#F3F5F9]">
    <HeaderBar right={isGuest?<span className="text-sm text-slate-300">Guest SOS · {guestPhone||"no phone yet"}</span>:<><span className="text-sm hidden sm:inline">{profile.email}</span><button onClick={onSignOut} className="text-sm underline">Sign out</button></>} />
    <main className="max-w-xl mx-auto px-4 py-6 space-y-4">
      <Call911 />
      {msg&&<p className="bg-white border border-slate-200 rounded-lg px-4 py-3 text-sm">{msg}</p>}

      {phase==="guestphone"&&<Card className="p-6">
        <Badge tone="amber">Quick Guest SOS</Badge>
        <h2 className="text-xl font-extrabold mt-2 text-[#0F172A]">Your phone number</h2>
        <p className="text-sm text-slate-600 mt-1">No account needed. Enter the best callback number — responders and dispatch will see it. SMS verification isn't connected yet, so the number is shown as <b>unverified</b>; nothing is texted to it automatically.</p>
        <label className={lbl}>Phone</label>
        <input className={inp} type="tel" value={guestPhone} onChange={e=>setGuestPhone(e.target.value)} placeholder="e.g. 512-555-0142"/>
        <Btn className="w-full mt-2" disabled={guestPhone.trim().length<7} onClick={()=>{ try{ localStorage.setItem("veloz-guest-phone",guestPhone.trim()); }catch{} setPhase("ready"); }}>Continue to SOS</Btn>
        <a href="/driver" className="block text-center text-sm text-[#2563EB] font-semibold mt-3">Sign in to your driver account instead</a>
      </Card>}

      {phase==="ready"&&<>
        <Card className="p-6 text-center">
          <img src="/icon.png" alt="" className="h-20 w-20 mx-auto rounded-2xl object-cover"/>
          <h1 className="text-2xl font-extrabold text-[#0F172A] mt-3">Roadside emergency?</h1>
          <p className="text-slate-600 text-sm mt-1">Tapping SOS starts location capture and a 3-second countdown. You can cancel before anything is sent.</p>
          <button onClick={startSos} className="mt-5 w-full bg-[#EF4444] hover:bg-[#DC2626] text-white font-black text-3xl rounded-2xl py-8 shadow-lg">SOS</button>
          <p className="text-xs text-slate-500 mt-3">Veloz SOS does not contact 911. For life-threatening emergencies call 911 above.</p>
        </Card>
        {queuedCount>0&&<Card className="p-4"><p className="font-semibold text-amber-800">An SOS is saved on this phone and not sent yet. Keep this page open — it retries automatically.</p></Card>}
      </>}

      {phase==="countdown"&&<Card className="p-8 text-center">
        <p className="text-slate-600 font-semibold">Sending your SOS in</p>
        <div className="text-8xl font-black text-[#EF4444] my-4">{count}</div>
        <p className="text-sm text-slate-500">{fix?`Location: ±${Math.round(fix.accuracy)} m`:"Getting your location…"}</p>
        <Btn color="red" className="w-full mt-6 py-4 text-xl" onClick={cancelSos}>Cancel — do not send</Btn>
      </Card>}

      {phase==="capturing"&&<Card className="p-8 text-center">
        <p className="text-xl font-bold text-[#0F172A]">Getting the best location…</p>
        <p className="text-sm text-slate-600 mt-2">{fix?`±${Math.round(fix.accuracy)} m — sending shortly with the best fix by 12 seconds.`:"Waiting for GPS. Keep this page open."}</p>
      </Card>}

      {phase==="sending"&&<Card className="p-8 text-center"><p className="font-bold">Sending…</p></Card>}

      {phase==="manual"&&<Card className="p-6">
        <h2 className="font-extrabold text-lg text-[#0F172A]">No GPS location</h2>
        <p className="text-sm text-slate-600 mt-1">Location permission may be off. Turn it on in your browser settings, or send your highway and mile by typing. Typed locations are marked <b>not GPS verified</b>.</p>
        <label className={lbl}>Highway</label><input className={inp} value={manual.highway} onChange={e=>setManual({...manual,highway:e.target.value})} placeholder="e.g. I-35"/>
        <label className={lbl}>Mile / exit</label><input className={inp} value={manual.mile} onChange={e=>setManual({...manual,mile:e.target.value})} placeholder="e.g. Mile 214"/>
        <Btn className="w-full mt-4" onClick={()=>sendWith(null,manual)}>Send SOS without GPS</Btn>
        <Btn color="ghost" className="w-full mt-2" onClick={()=>setPhase("ready")}>Back</Btn>
      </Card>}

      {phase==="queued"&&<Card className="p-6 text-center">
        <Badge tone="amber">Not sent yet</Badge>
        <h2 className="text-xl font-extrabold mt-3">Saved on this phone</h2>
        <p className="text-sm text-slate-600 mt-1">No signal right now. This SOS will retry automatically while this page stays open. Each SOS has a unique ID, so retries can't create duplicates.</p>
        <div className="grid grid-cols-2 gap-2 mt-5">{issueOptions.slice(0,4).map(i=><Btn key={i.id} color="ghost" onClick={()=>pickIssue(i.id)}>{i.label}</Btn>)}</div>
        <div className="grid grid-cols-2 gap-2 mt-2">{issueOptions.slice(4).map(i=><Btn key={i.id} color="ghost" onClick={()=>pickIssue(i.id)}>{i.label}</Btn>)}</div>
      </Card>}

      {phase==="issue"&&<Card className="p-6">
        <Badge tone="green">SOS received</Badge>
        <h2 className="text-xl font-extrabold mt-2 text-[#0F172A]">What do you need?</h2>
        <p className="text-xs text-slate-500">Highway and milepost are looked up separately and never delay your SOS.</p>
        <div className="grid grid-cols-2 gap-2 mt-4">{issueOptions.map(i=><Btn key={i.id} color="ghost" onClick={()=>pickIssue(i.id, incident?.has_trailer??false)}>{i.label}</Btn>)}</div>
        <label className="flex items-center gap-2 mt-4 text-sm font-medium"><input type="checkbox" checked={!!incident?.has_trailer} onChange={e=>setIncident({...incident,has_trailer:e.target.checked})}/> Attached trailer</label>
      </Card>}

      {phase==="tracker"&&incident&&<Card className="p-6">
        <div className="flex items-center justify-between"><h2 className="text-xl font-extrabold text-[#0F172A]">Live responder tracker</h2><Badge tone={incident.status==="sos_received"?"red":"blue"}>{STATUS_LABEL[incident.status]}</Badge></div>
        <ol className="mt-4 space-y-2">{INCIDENT_FLOW.map((s,i)=><li key={s} className={`flex items-center gap-2 text-sm ${i<=stepIdx?"text-[#0F172A] font-semibold":"text-slate-400"}`}><span className={`h-6 w-6 rounded-full flex items-center justify-center text-xs ${i<=stepIdx?"bg-[#2563EB] text-white":"bg-slate-200"}`}>{i+1}</span>{STATUS_LABEL[s]}</li>)}</ol>
        <div className="mt-4 bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm">
          {vendor? <p><b>Responder:</b> {vendor.company_name}{incident.eta_at&&<> · <b>ETA</b> {new Date(incident.eta_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</>}</p> : <p className="text-slate-600"><b>Waiting for a responder</b> — ETA appears once a vendor or patrol accepts.</p>}
          <p className="text-slate-500 mt-1">{incident.highway||"Highway lookup pending"} {incident.milepost||""} {incident.lat?`· ${incident.lat.toFixed(5)}, ${incident.lng.toFixed(5)}`:"· coordinates pending"}</p>
        </div>
        {vendor?.phone&&<div className="grid grid-cols-2 gap-2 mt-4"><a href={`tel:${vendor.phone}`} className="text-center bg-[#2563EB] text-white rounded-md py-2.5 font-semibold">Call responder</a><a href={`sms:${vendor.phone}`} className="text-center bg-white border border-slate-300 rounded-md py-2.5 font-semibold">Text</a></div>}
        {incident.lat!=null&&<p className="text-xs text-slate-400 mt-3">Map preview: your pin is at {incident.lat.toFixed(5)}, {incident.lng.toFixed(5)}{incident.accuracy_m?` (±${Math.round(incident.accuracy_m)} m)`:""}.</p>}
        {incident.driver_tier&&<p className="text-xs text-slate-400 mt-1">Driver type: {incident.driver_tier==="commercial"?"Commercial ($150 dispatch fee, not charged until payments are connected)":incident.driver_tier==="consumer"?"Consumer motorist ($45 passenger coordination fee, not charged until payments are connected)":"Government patrol"}{isGuest&&" · phone unverified"}</p>}
      </Card>}

      {phase==="tracker"&&incident?.id&&!isGuest&&<IncidentChat incidentId={incident.id}/>}
    </main>
  </div>;
}
const inp="w-full rounded-md border border-slate-300 px-3 py-2 text-sm mb-3 bg-white";
const lbl="block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1";
