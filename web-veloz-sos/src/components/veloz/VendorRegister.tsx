import { useEffect, useRef, useState } from "react";
import { Btn, inputCls, labelCls, HeaderBar, Badge } from "./ui";
import { ISSUES, PASSENGER_SERVICES, VEHICLE_TIERS } from "@/lib/veloz-utils";

const RATES:[string,string][]=[["callout_fee","Callout fee ($)"],["hourly_rate","Hourly rate ($)"],["hookup_fee","Hookup fee ($)"],["trailer_addon_fee","Attached-trailer add-on ($)"],["per_mile_rate","Per mile beyond coverage ($)"],["winch_rate","Winch rate ($)"],["goa_fee","GOA / gate fee ($)"]];
const AGREEMENT="I agree that repairs totalling over $500 need dispatcher approval before work begins, that the rates above are locked once HQ approves them, and that Veloz SOS may text me dispatch offers at the phone above (message rates may apply; reply STOP to opt out).";

export function VendorRegister(){
  const [step,setStep]=useState(0); const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [done,setDone]=useState<any>(null);
  const [f,setF]=useState<any>({company_name:"",phone:"",city:"",state:"",zip:"",vehicle_tier:"commercial",service_types:[],coverage_radius_miles:50,can_tow_attached_trailer:false,dispatch_phone_confirm:false,coi_expiry:"",auto_liability_1m:false,general_liability_1m:false,onhook_cargo:"na",sms_consent:false,signature_name:"",signature_title:"",lat:"",lng:""});
  const [rates,setRates]=useState<any>({callout_fee:"",hourly_rate:"",hookup_fee:"",trailer_addon_fee:"",per_mile_rate:"",after_hours_pct:"",winch_rate:"",goa_fee:""});
  const [notOffered,setNotOffered]=useState<any>({});
  const [w9,setW9]=useState<File|null>(null); const [coi,setCoi]=useState<File|null>(null);
  const [vesn,setVesn]=useState(""); const [privateToken,setPrivateToken]=useState("");
  const [hqNote,setHqNote]=useState("");
  const canvasRef=useRef<HTMLCanvasElement|null>(null); const drawing=useRef(false); const [signed,setSigned]=useState(false);
  const savedKey="veloz-vendor-draft";

  useEffect(()=>{ try{ const d=JSON.parse(localStorage.getItem(savedKey)||"null"); if(d){ setF({...f,...d.f}); setRates(d.rates||rates);} }catch{} 
    const q=new URLSearchParams(location.search); const vid=q.get("vendor_id"); const code=q.get("code"); if(vid) setVesn(vid); if(code) setPrivateToken(code);
    if(vid){ fetch(`/api/vendor-prefill?vendor_id=${encodeURIComponent(vid)}`).then(r=>r.json()).then((j:any)=>{ if(j.found) setF((p:any)=>({...p,...j.vendor})); }).catch(()=>{}); }
    if(code){ fetch(`/api/vendor-submission?code=${encodeURIComponent(code)}`).then(r=>r.json()).then((j:any)=>{ if(j.submission){ const d=j.submission.data; setF((p:any)=>({...p,...d})); setRates(d.locked_rate_card||rates); setHqNote(j.submission.hq_note||""); setVesn(j.submission.vesn_id||""); } }).catch(()=>{}); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  useEffect(()=>{ try{ localStorage.setItem(savedKey,JSON.stringify({f,rates})); }catch{} },[f,rates]);

  function toggleSvc(id:string){ setF({...f,service_types:f.service_types.includes(id)?f.service_types.filter((x:string)=>x!==id):[...f.service_types,id]}); }
  function initCanvas(){ const c=canvasRef.current; if(!c) return; const ctx=c.getContext("2d"); if(ctx){ ctx.strokeStyle="#0F172A"; ctx.lineWidth=2; ctx.lineCap="round"; } }
  useEffect(()=>{ if(step===3) setTimeout(initCanvas,50); },[step]);
  function draw(e:any){ const c=canvasRef.current; if(!c) return; const r=c.getBoundingClientRect(); const x=(e.touches?e.touches[0].clientX:e.clientX)-r.left; const y=(e.touches?e.touches[0].clientY:e.clientY)-r.top; const ctx=c.getContext("2d"); if(!ctx) return; if(!drawing.current) return; ctx.beginPath(); ctx.moveTo((draw as any)._px||x,(draw as any)._py||y); ctx.lineTo(x,y); ctx.stroke(); (draw as any)._px=x;(draw as any)._py=y; setSigned(true); }

  async function submit(){
    setError(""); setBusy(true);
    try{
      const fd=new FormData();
      fd.set("company_name",f.company_name); fd.set("phone",f.phone); fd.set("city",f.city); fd.set("state",f.state); fd.set("zip",f.zip);
      fd.set("vendor_id",vesn); fd.set("private_token",privateToken);
      fd.set("vehicle_tier",f.vehicle_tier||"commercial"); fd.set("service_types",f.service_types.join(",")); fd.set("coverage_radius_miles",String(f.coverage_radius_miles));
      fd.set("can_tow_attached_trailer",String(f.can_tow_attached_trailer)); fd.set("dispatch_phone_confirm",String(f.dispatch_phone_confirm));
      fd.set("coi_expiry",f.coi_expiry); fd.set("auto_liability_1m",String(f.auto_liability_1m)); fd.set("general_liability_1m",String(f.general_liability_1m));
      fd.set("onhook_cargo",f.onhook_cargo); fd.set("sms_consent",String(f.sms_consent)); fd.set("lat",f.lat||""); fd.set("lng",f.lng||"");
      const rateOut:any={}; for(const k of Object.keys(rates)) rateOut[k]=notOffered[k]?"":rates[k];
      fd.set("locked_rate_card",JSON.stringify(rateOut));
      fd.set("signature_name",f.signature_name); fd.set("signature_title",f.signature_title); fd.set("signature_at",new Date().toISOString()); fd.set("agreement_text",AGREEMENT);
      if(w9) fd.set("w9",w9); if(coi) fd.set("coi",coi);
      const sig=canvasRef.current?.toDataURL()||""; fd.set("signature_image",sig);
      const r=await fetch("/api/vendor-register",{method:"POST",body:fd}); const j:any=await r.json();
      if(!r.ok) throw new Error(j.error||"Submission failed");
      localStorage.removeItem(savedKey); setDone(j);
    }catch(e:any){ setError(e.message); } finally{ setBusy(false); }
  }

  const steps=["Shop setup","Insurance & W-9","Rate card","Sign & submit"];
  return <div className="min-h-screen bg-[#F3F5F9]">
    <HeaderBar right={<span className="text-sm text-slate-300">Vendor registration</span>} />
    <main className="max-w-2xl mx-auto px-4 py-6">
      {done? <div className="bg-white rounded-lg border p-8 text-center">
        <Badge tone="green">Submitted for review</Badge>
        <h1 className="text-2xl font-extrabold text-[#0F172A] mt-3">Thank you — {done.vesn_id}</h1>
        <p className="text-slate-600 text-sm mt-2">Your shop is <b>pending review</b>. HQ will call to confirm your identity before approval. You will not receive jobs while pending.</p>
        {!done.identity_confirmed&&<p className="text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-3 text-sm mt-4">Identity not confirmed yet — HQ must call the phone originally on file.</p>}
      </div> : <>
      <h1 className="text-2xl font-extrabold text-[#0F172A]">Register your shop</h1>
      <p className="text-sm text-slate-500">Step {step+1} of 4 · {steps[step]}</p>
      <div className="flex gap-1 mt-3 mb-5">{steps.map((s,i)=><div key={s} className={`h-1.5 flex-1 rounded ${i<=step?"bg-[#2563EB]":"bg-slate-300"}`}/>)}</div>
      {hqNote&&<p className="bg-amber-50 border border-amber-300 text-amber-900 rounded-md p-3 text-sm mb-4">HQ note: {hqNote}</p>}
      {error&&<p className="bg-red-50 border border-red-300 text-red-800 rounded-md p-3 text-sm mb-4">{error}</p>}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
      {step===0&&<div className="space-y-4">
        <div><label className={labelCls}>Company name</label><input className={inputCls} value={f.company_name} onChange={e=>setF({...f,company_name:e.target.value})}/></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className={labelCls}>24/7 dispatch phone</label><input className={inputCls} value={f.phone} onChange={e=>setF({...f,phone:e.target.value})} placeholder="(555) 010-0000"/></div>
          <div><label className={labelCls}>City</label><input className={inputCls} value={f.city} onChange={e=>setF({...f,city:e.target.value})}/></div>
          <div><label className={labelCls}>State</label><input className={inputCls} value={f.state} onChange={e=>setF({...f,state:e.target.value})} placeholder="TX"/></div>
          <div><label className={labelCls}>ZIP</label><input className={inputCls} value={f.zip} onChange={e=>setF({...f,zip:e.target.value})}/></div>
          <div><label className={labelCls}>Latitude (optional)</label><input className={inputCls} value={f.lat} onChange={e=>setF({...f,lat:e.target.value})}/></div>
          <div><label className={labelCls}>Longitude (optional)</label><input className={inputCls} value={f.lng} onChange={e=>setF({...f,lng:e.target.value})}/></div>
        </div>
        <div><label className={labelCls}>Vehicle tier / network (required)</label>
          <select className={inputCls} value={f.vehicle_tier} onChange={e=>setF({...f,vehicle_tier:e.target.value})}>{VEHICLE_TIERS.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>
          <p className="text-xs text-slate-400 mt-1">Commercial shops serve Class 3–8 trucks. Light-duty shops serve passenger cars and pickups. Choose Both if you run both fleets — dispatch never crosses networks.</p></div>
        <div><span className={labelCls}>Services offered (choose at least one)</span>
          {f.vehicle_tier!=="light_duty"&&<><p className="text-xs font-semibold text-slate-500 mt-1 mb-1">Commercial services</p><div className="grid sm:grid-cols-2 gap-2">{ISSUES.map(i=><label key={i.id} className="flex gap-2 items-center border border-slate-200 rounded-md px-3 py-2 text-sm"><input type="checkbox" checked={f.service_types.includes(i.id)} onChange={()=>toggleSvc(i.id)}/>{i.label}</label>)}</div></>}
          {f.vehicle_tier!=="commercial"&&<><p className="text-xs font-semibold text-slate-500 mt-2 mb-1">Light-duty passenger services</p><div className="grid sm:grid-cols-2 gap-2">{PASSENGER_SERVICES.filter(i=>f.vehicle_tier!=="light_duty"?!ISSUES.some(c=>c.id===i.id):true).map(i=><label key={i.id} className="flex gap-2 items-center border border-slate-200 rounded-md px-3 py-2 text-sm"><input type="checkbox" checked={f.service_types.includes(i.id)} onChange={()=>toggleSvc(i.id)}/>{i.label}</label>)}</div></>}
        </div>
        <div><label className={labelCls}>Coverage radius: {f.coverage_radius_miles} miles</label>
          <input type="range" min={10} max={100} step={5} value={f.coverage_radius_miles} onChange={e=>setF({...f,coverage_radius_miles:Number(e.target.value)})} className="w-full"/>
          <div className="flex justify-between text-xs text-slate-400"><span>10</span><span>25</span><span>50</span><span>75</span><span>100</span></div></div>
        <label className="flex gap-2 items-center text-sm font-medium"><input type="checkbox" checked={f.can_tow_attached_trailer} onChange={e=>setF({...f,can_tow_attached_trailer:e.target.checked})}/> Can tow an attached trailer</label>
        <label className="flex gap-2 items-center text-sm font-medium"><input type="checkbox" checked={f.dispatch_phone_confirm} onChange={e=>setF({...f,dispatch_phone_confirm:e.target.checked})}/> I confirm this phone is answered 24/7 for dispatch</label>
        <Btn className="w-full" onClick={()=>{ if(!f.company_name||!f.phone) return setError("Company name and phone are required"); if(!["commercial","light_duty","both"].includes(f.vehicle_tier)) return setError("Choose your vehicle tier / network"); if(!f.service_types.length) return setError("Choose at least one service"); if(!f.dispatch_phone_confirm) return setError("Confirm the 24/7 dispatch phone"); setError(""); setStep(1); }}>Continue</Btn>
      </div>}
      {step===1&&<div className="space-y-4">
        <div><label className={labelCls}>W-9 (PDF or photo, up to 10 MB) — stored privately</label><input type="file" accept=".pdf,image/*" onChange={e=>setW9(e.target.files?.[0]||null)} className={inputCls}/>{w9&&<p className="text-xs mt-1">{w9.name}</p>}</div>
        <div><label className={labelCls}>Insurance certificate (PDF or photo, up to 10 MB)</label><input type="file" accept=".pdf,image/*" onChange={e=>setCoi(e.target.files?.[0]||null)} className={inputCls}/>{coi&&<p className="text-xs mt-1">{coi.name}</p>}</div>
        <div><label className={labelCls}>Certificate expiry</label><input type="date" className={inputCls} value={f.coi_expiry} onChange={e=>setF({...f,coi_expiry:e.target.value})}/></div>
        <label className="flex gap-2 items-start text-sm"><input type="checkbox" className="mt-1" checked={f.auto_liability_1m} onChange={e=>setF({...f,auto_liability_1m:e.target.checked})}/> I certify commercial auto liability of at least $1,000,000 is in force.</label>
        <label className="flex gap-2 items-start text-sm"><input type="checkbox" className="mt-1" checked={f.general_liability_1m} onChange={e=>setF({...f,general_liability_1m:e.target.checked})}/> I certify general liability of at least $1,000,000 is in force.</label>
        <div><span className={labelCls}>On-hook / cargo $100K+</span>
          <label className="flex gap-2 text-sm"><input type="radio" checked={f.onhook_cargo==="yes"} onChange={()=>setF({...f,onhook_cargo:"yes"})}/> Yes, in force (required for towing/winch)</label>
          <label className="flex gap-2 text-sm mt-1"><input type="radio" checked={f.onhook_cargo==="na"} onChange={()=>setF({...f,onhook_cargo:"na"})}/> Not applicable to my services</label>
          <label className="flex gap-2 text-sm mt-1"><input type="radio" checked={f.onhook_cargo==="no"} onChange={()=>setF({...f,onhook_cargo:"no"})}/> No</label></div>
        <div className="flex gap-2"><Btn color="ghost" onClick={()=>setStep(0)}>Back</Btn><Btn className="flex-1" onClick={()=>{ if(!w9||!coi) return setError("Both documents are required"); if(w9.size>10*1024*1024||coi.size>10*1024*1024) return setError("Files must be 10 MB or smaller"); if(!f.coi_expiry||new Date(f.coi_expiry)<=new Date()) return setError("Certificate expiry must be in the future"); if(!f.auto_liability_1m||!f.general_liability_1m) return setError("Both $1M insurance boxes are required"); setError(""); setStep(2); }}>Continue</Btn></div>
      </div>}
      {step===2&&<div className="space-y-3">
        <p className="text-sm text-slate-600">These rates lock when HQ approves you. Leave a field blank and tick <b>Not offered</b> if you don't offer it — blank is stored as empty, not zero.</p>
        {RATES.map(([k,label])=><div key={k} className="flex items-end gap-2"><div className="flex-1"><label className={labelCls}>{label}</label><input className={inputCls} inputMode="decimal" disabled={notOffered[k]} value={rates[k]} onChange={e=>setRates({...rates,[k]:e.target.value})} placeholder={notOffered[k]?"Not offered":"0"}/></div><label className="text-xs pb-2 flex gap-1 items-center"><input type="checkbox" checked={!!notOffered[k]} onChange={e=>setNotOffered({...notOffered,[k]:e.target.checked})}/>Not offered</label></div>)}
        <div><label className={labelCls}>After-hours surcharge (%)</label><input className={inputCls} inputMode="decimal" value={rates.after_hours_pct} onChange={e=>setRates({...rates,after_hours_pct:e.target.value})} placeholder="0"/><p className="text-xs text-slate-400 mt-1">Maximum 35% — enforced on the server too.</p></div>
        <p className="text-xs text-slate-500">Per-mile rate applies beyond your no-surcharge coverage radius.</p>
        <div className="flex gap-2"><Btn color="ghost" onClick={()=>setStep(1)}>Back</Btn><Btn className="flex-1" onClick={()=>setStep(3)}>Continue</Btn></div>
      </div>}
      {step===3&&<div className="space-y-4">
        <p className="text-sm bg-slate-50 border border-slate-200 rounded-md p-3">{AGREEMENT}</p>
        <div><label className={labelCls}>Signature</label>
          <canvas ref={canvasRef} width={560} height={160} className="w-full border border-slate-300 rounded-md bg-white touch-none"
            onMouseDown={e=>{drawing.current=true; initCanvas(); draw(e);}} onMouseUp={()=>drawing.current=false} onMouseLeave={()=>drawing.current=false} onMouseMove={draw}
            onTouchStart={e=>{drawing.current=true; initCanvas(); draw(e);}} onTouchEnd={()=>drawing.current=false} onTouchMove={draw}/>
          <button type="button" className="text-xs underline mt-1" onClick={()=>{const c=canvasRef.current; c?.getContext("2d")?.clearRect(0,0,c.width,c.height); setSigned(false);}}>Clear signature</button></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className={labelCls}>Printed name</label><input className={inputCls} value={f.signature_name} onChange={e=>setF({...f,signature_name:e.target.value})}/></div>
          <div><label className={labelCls}>Title</label><input className={inputCls} value={f.signature_title} onChange={e=>setF({...f,signature_title:e.target.value})}/></div>
        </div>
        <label className="flex gap-2 items-start text-sm border border-slate-200 rounded-md p-3"><input type="checkbox" className="mt-1" checked={f.sms_consent} onChange={e=>setF({...f,sms_consent:e.target.checked})}/><span><b>Optional:</b> Veloz SOS may text me dispatch offers at my phone. Message/data rates may apply. Reply STOP to opt out. Declining does not block registration — HQ will call instead.</span></label>
        <div className="flex gap-2"><Btn color="ghost" onClick={()=>setStep(2)}>Back</Btn><Btn className="flex-1" color="navy" disabled={busy||!signed} onClick={submit}>{busy?"Submitting…":signed?"Sign & submit":"Draw your signature to submit"}</Btn></div>
      </div>}
      </div>
      <p className="text-xs text-slate-400 mt-4">Have a VESN ID from HQ? Open the link HQ sent you — your company details will be pre-filled for editing. Previously submitted documents and rates are never shown.</p>
      </>}
    </main>
  </div>;
}
