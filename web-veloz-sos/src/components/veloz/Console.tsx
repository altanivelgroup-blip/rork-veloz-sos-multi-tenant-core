import { useCallback, useEffect, useMemo, useState } from "react";
import { IncidentChat } from "./IncidentChat";
import { LiveOpsMap } from "./LiveOpsMap";
import { sosData, type Profile, type Tenant } from "@/lib/sos-data";
import { ISSUES, PASSENGER_SERVICES, VEHICLE_TIERS, tierLabel, vehicleTierOf, inferVehicleTier, INCIDENT_FLOW, STATUS_LABEL, haversineMiles, money, recovery, stateCostFor } from "@/lib/veloz-utils";
import { Badge, Btn, Card, Empty, HeaderBar, inputCls, labelCls } from "./ui";

const TABS=["Command","Incidents","Vendors","Tenants","Billing","County recovery"] as const;

export function Console({profile,tenant,integrations,onSignOut}:{profile:Profile;tenant:Tenant|null;integrations:{stripe:boolean;twilio:boolean};onSignOut:()=>void}){
  const [tab,setTab]=useState<(typeof TABS)[number]>("Command");
  const [provisionPrefill,setProvisionPrefill]=useState<any>(null); // HQ map "Provision State" shortcut -> Tenants form prefill
  const [tenants,setTenants]=useState<Tenant[]>([]);
  const [incidents,setIncidents]=useState<any[]>([]); const [vendors,setVendors]=useState<any[]>([]);
  const [patrols,setPatrols]=useState<any[]>([]); const [submissions,setSubmissions]=useState<any[]>([]);
  const [payments,setPayments]=useState<any[]>([]); const [aids,setAids]=useState<any[]>([]);
  const [profiles,setProfiles]=useState<any[]>([]); const [rotations,setRotations]=useState<any[]>([]);
  const [sel,setSel]=useState<any>(null); const [logs,setLogs]=useState<any[]>([]); const [ests,setEsts]=useState<any[]>([]);
  const [inspectId,setInspectId]=useState<string|null>(null);
  const [msg,setMsg]=useState(""); const [loading,setLoading]=useState(true);
  const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
  const readOnly=!!inspectId;
  const inspectTenant=tenants.find(t=>t.id===inspectId);
  const token=async()=>(await sosData.auth.getSession()).data.session?.access_token;
  const api=async(path:string,body:any)=>{ const r=await fetch(path,{method:"POST",headers:{Authorization:`Bearer ${await token()}`,"Content-Type":"application/json"},body:JSON.stringify(body)}); const j:any=await r.json(); if(!r.ok) throw new Error(j.error||"Failed"); return j; };

  const load=useCallback(async()=>{
    const [t,i,v,p,s,cp,ma,pr,ro]=await Promise.all([
      sosData.from("tenants").select("*").order("created_at"),
      sosData.from("incidents").select("*,tenants(name),vendors!incidents_assigned_vendor_id_fkey(company_name,phone)").order("created_at",{ascending:false}).limit(200),
      sosData.from("vendors").select("*").order("company_name"),
      sosData.from("patrol_units").select("*,tenants(name)").order("name"),
      profile.role==="super_admin"?sosData.from("vendor_submissions").select("*").eq("status","pending_review").order("created_at",{ascending:false}):Promise.resolve({data:[]}),
      sosData.from("county_payments").select("*").order("received_date",{ascending:false}),
      sosData.from("mutual_aid_events").select("*").order("created_at",{ascending:false}),
      sosData.from("profiles").select("*"),
      sosData.from("rotation_entries").select("*,vendors(company_name)"),
    ]);
    const failure=[t,i,v,p,s,cp,ma,pr,ro].find(x=>"error" in x&&x.error);if(failure&&"error" in failure&&failure.error)setMsg("SOS data could not load: "+failure.error.message);
    if(t.data) setTenants(t.data as Tenant[]); if(i.data) setIncidents(i.data); if(v.data) setVendors(v.data);
    if(p.data) setPatrols(p.data); if(s.data) setSubmissions(s.data); if(cp.data) setPayments(cp.data);
    if(ma.data) setAids(ma.data); if(pr.data) setProfiles(pr.data); if(ro.data) setRotations(ro.data);
    setLoading(false);
  },[profile.role]);
  useEffect(()=>{ load(); const t=setInterval(load,12000); return ()=>clearInterval(t); },[load]);
  useEffect(()=>{ if(!sel) return; (async()=>{ const [l,e]=await Promise.all([sosData.from("incident_logs").select("*").eq("incident_id",sel.id).order("created_at"),sosData.from("estimates").select("*").eq("incident_id",sel.id).order("created_at")]); setLogs(l.data||[]); setEsts(e.data||[]); const fresh=incidents.find(x=>x.id===sel.id); if(fresh) setSel(fresh); })(); },[sel?.id,incidents.length]);

  const scopeIncidents = inspectId?incidents.filter(i=>i.tenant_id===inspectId):incidents;
  const open=scopeIncidents.filter(i=>i.status!=="cleared");
  const counties=useMemo(()=>{ const st=profile.role==="state_admin"?tenant:tenants.find(t=>t.id===tenant?.id); return tenants.filter(t=>t.tenant_type==="county_sub"&&(profile.role==="super_admin"?(!tenant||t.parent_tenant_id===tenant.id):t.parent_tenant_id===profile.tenant_id)); },[tenants,profile,tenant]);
  const stateTenant = tenant?.tenant_type==="state_master"?tenant:tenants.find(t=>t.id===tenant?.parent_tenant_id)||null;
  const activeCounties=counties.filter(c=>c.status==="active");
  const cost=stateCostFor(stateTenant||tenant,activeCounties.length);
  const received=payments.filter(p=>String(p.for_month).startsWith(month)&&(p.state_tenant_id===(stateTenant?.id||tenant?.id)||profile.role==="super_admin")).reduce((a,p)=>a+Number(p.amount),0);
  const rec=recovery(received,cost);

  async function advance(inc:any,status:string){ if(readOnly) return setMsg("Read-only inspection — changes are disabled."); const {error}=await sosData.from("incidents").update({status}).eq("id",inc.id); if(error) setMsg(error.message); else { setMsg(`Incident moved to ${STATUS_LABEL[status]}`); load(); } }
  async function runDispatch(inc:any){ if(readOnly) return setMsg("Read-only inspection."); try{ const j=await api("/api/dispatch-run",{incidentId:inc.id}); setMsg(j.note||`${j.note?"":""}Offered to ${j.matches?.length||0} vendor(s) via VelozOS messaging.${j.texting?"":" SMS is not connected — approved vendors get the in-app offer; imported vendors may need a call."}`); load(); }catch(e:any){ setMsg(e.message);} }
  async function decideEst(e:any,approve:boolean){ try{ await api("/api/estimate-decide",{estimateId:e.id,approve}); setMsg(approve?"Estimate approved.":"Estimate declined."); load(); }catch(err:any){ setMsg(err.message);} }

  return <div className="min-h-screen bg-[#F3F5F9] w-full max-w-full overflow-x-hidden">
    <HeaderBar right={<><span className="text-sm hidden md:inline">{profile.email} · {profile.role.replaceAll("_"," ")}</span><a href="/driver" className="bg-[#EF4444] text-white text-sm font-bold rounded-md px-3 py-1.5">Driver SOS</a><button onClick={onSignOut} className="text-sm underline">Sign out</button></>} />
    <nav className="bg-[#0F172A] text-white border-t border-white/10 sticky top-16 z-30"><div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto">
      {TABS.filter(t=>t!=="County recovery"||["super_admin","state_admin"].includes(profile.role)).map(t=><button key={t} onClick={()=>setTab(t)} className={`px-4 py-2.5 text-sm font-semibold whitespace-nowrap ${tab===t?"text-white border-b-2 border-[#2563EB]":"text-slate-300"}`}>{t}{t==="Vendors"&&profile.role==="super_admin"&&submissions.length>0?` (${submissions.length} pending)`:""}</button>)}
      <button onClick={load} className="ml-auto text-xs text-slate-300 px-2">↻ Refresh</button>
    </div></nav>
    {inspectTenant&&<div className="bg-amber-600 text-white text-center text-sm font-semibold py-2 px-4">Viewing {inspectTenant.name}, read only <button className="underline ml-3" onClick={()=>setInspectId(null)}>Exit inspection</button></div>}
    <main className="w-full max-w-full overflow-x-hidden mx-auto px-4 py-6 space-y-5">
      {msg&&<p className="bg-white border border-slate-200 rounded-lg px-4 py-3 text-sm flex justify-between">{msg}<button onClick={()=>setMsg("")} className="underline text-slate-400">dismiss</button></p>}
      {loading&&<p className="text-slate-500 text-sm">Loading…</p>}
      {tab==="Command"&&<CommandView incidents={scopeIncidents} open={open} patrols={patrols} vendors={vendors} sel={sel} setSel={setSel} logs={logs} ests={ests} advance={advance} runDispatch={runDispatch} decideEst={decideEst} readOnly={readOnly} profile={profile} tenant={tenant} reload={load} api={api} setMsg={setMsg} integrations={integrations} tenants={tenants} aids={aids} inspectTenant={inspectTenant} onProvisionState={(code:string,name:string)=>{setProvisionPrefill({name,state_code:code});setTab("Tenants");}}/>}
      {tab==="Incidents"&&<Card className="p-0 overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-3">Status</th><th>Driver / unit</th><th>Tenant</th><th>Highway</th><th>Need</th><th>Responder</th><th>ETA</th><th>Fee</th><th></th></tr></thead><tbody>{scopeIncidents.map(i=><tr key={i.id} className="border-t"><td className="p-3"><Badge tone={i.status==="sos_received"?"red":i.status==="cleared"?"green":"blue"}>{STATUS_LABEL[i.status]}</Badge></td><td>{i.driver_name||"—"}</td><td>{i.tenants?.name}</td><td>{i.highway||"—"} {i.milepost||""}{!i.gps_verified&&<Badge tone="amber"> not GPS verified</Badge>}</td><td>{[...ISSUES,...PASSENGER_SERVICES].find(x=>x.id===i.issue_type)?.label||"Not picked yet"}</td><td>{i.vendors?.company_name||"Unassigned"}</td><td>{i.eta_at?new Date(i.eta_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"—"}</td><td>{i.dispatch_fee_status}</td><td><button className="text-[#2563EB] font-semibold" onClick={()=>{setSel(i); setTab("Command");}}>Open</button></td></tr>)}</tbody></table>{!scopeIncidents.length&&<div className="p-6"><Empty>No incidents yet. Drivers open the Driver SOS page to send one.</Empty></div>}</Card>}
      {tab==="Vendors"&&<VendorsView vendors={vendors} submissions={submissions} profile={profile} reload={load} setMsg={setMsg} rotations={rotations} tenant={tenant}/>}
      {tab==="Tenants"&&<TenantsView tenants={tenants} profiles={profiles} profile={profile} tenant={tenant} reload={load} api={api} setMsg={setMsg} setTab={setTab} provisionPrefill={provisionPrefill}/>}
      {tab==="Billing"&&<BillingView profile={profile} tenant={tenant} tenants={tenants} incidents={incidents} counties={counties} integrations={integrations} reload={load} setMsg={setMsg} readOnly={readOnly}/>}
      {tab==="County recovery"&&<RecoveryView counties={counties} stateTenant={stateTenant||tenant} cost={cost} received={received} rec={rec} month={month} setMonth={setMonth} payments={payments} patrols={patrols} incidents={incidents} aids={aids} reload={load} api={api} setMsg={setMsg} setInspectId={setInspectId} profile={profile} integrations={integrations}/>}
    </main>
  </div>;
}

function CommandView(p:any){
  const [pay,setPay]=useState<any>({method:"EFS",amount:"",reference:""});
  const cleared30=p.incidents.filter((i:any)=>i.status==="cleared"&&i.cleared_at&&new Date(i.cleared_at)>new Date(Date.now()-30*864e5)).length;
  const activePatrols=p.patrols.filter((u:any)=>u.status!=="off_duty").length;
  return <div className="grid lg:grid-cols-3 gap-5">
    <div className="lg:col-span-2 space-y-5 min-w-0">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Open SOS (red)",p.open.filter((i:any)=>i.status==="sos_received").length,"text-red-600"],["Active incidents",p.open.length,"text-[#0F172A]"],["Cleared, 30 days",cleared30,"text-[#0F172A]"],["Patrols on duty",activePatrols,"text-[#0F172A]"]].map(([l,v,c]:any)=><Card key={l} className="p-4"><p className="text-xs uppercase text-slate-400 font-semibold">{l}</p><p className={`text-3xl font-extrabold ${c}`}>{v}</p></Card>)}
      </div>
      {p.integrations&&<p className="text-xs text-slate-500">{p.integrations.twilio?"Texting connected.":"Texting not connected — dispatch matches appear for manual calling; no text is recorded as sent."} {p.integrations.stripe?"Stripe connected.":"Stripe not connected — $150 fees stay “Not charged”."}</p>}
      <LiveOpsMap incidents={p.incidents} vendors={p.vendors} patrols={p.patrols} profile={p.profile} tenant={p.tenant} inspectTenant={p.inspectTenant} aids={p.aids} sel={p.sel} onSelect={p.setSel} tenants={p.tenants} onProvisionState={p.onProvisionState}/>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card className="p-0 overflow-hidden min-w-0"><h2 className="font-extrabold text-[#0F172A] p-4 border-b">Live incidents</h2>
        {p.open.length===0&&<div className="p-4"><Empty>No open incidents right now.</Empty></div>}
        {p.open.map((i:any)=><button key={i.id} onClick={()=>p.setSel(i)} className={`w-full text-left px-4 py-3 border-b flex items-center gap-3 hover:bg-slate-50 ${p.sel?.id===i.id?"bg-blue-50":""}`}><Badge tone={i.status==="sos_received"?"red":"blue"}>{STATUS_LABEL[i.status]}</Badge><span className="font-semibold flex-1">{i.driver_name||"Driver"} <span className="text-slate-400 font-normal">· {i.tenants?.name} · {i.highway||"Location pending"}</span></span><span className="text-xs text-slate-400">{i.eta_at?"ETA "+new Date(i.eta_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):i.issue_type?"No responder yet":"Waiting for issue choice"}</span></button>)}
      </Card>
      <Card className="p-4 min-w-0"><h3 className="font-extrabold text-[#0F172A] mb-2">Patrol units</h3>
        {p.patrols.length===0&&<p className="text-sm text-slate-500">No patrol units set up yet.</p>}
        <ul className="text-sm space-y-1">{p.patrols.map((u:any)=><li key={u.id} className="flex justify-between"><span><b>{u.name}</b> <span className="text-slate-400">{u.tenants?.name} · {u.area_label||""}</span></span><Badge tone={u.status==="off_duty"?"slate":"green"}>{u.status.replaceAll("_"," ")}</Badge></li>)}</ul>
        {!p.readOnly&&<PatrolForm tenants={p.tenants} profile={p.profile} reload={p.reload} setMsg={p.setMsg}/>}
      </Card>
      </div>
    </div>
    <div>
      {p.sel? <Card className="p-5 space-y-4">
        <div className="flex justify-between"><h2 className="font-extrabold text-[#0F172A]">{p.sel.driver_name||"Incident"}</h2><Badge tone={p.sel.status==="sos_received"?"red":"blue"}>{STATUS_LABEL[p.sel.status]}</Badge></div>
        <ol className="flex gap-1">{INCIDENT_FLOW.map((s:string,idx:number)=>{ const cur=INCIDENT_FLOW.indexOf(p.sel.status); return <li key={s} className="flex-1 text-center"><div className={`h-2 rounded ${idx<=cur?"bg-[#2563EB]":"bg-slate-200"}`}/><span className="text-[10px] text-slate-400">{STATUS_LABEL[s].split(" ")[0]}</span></li>; })}</ol>
        <div className="text-sm space-y-1">
          <p><b>Tenant:</b> {p.sel.tenants?.name}</p>
          <p><b>Location:</b> {p.sel.lat!=null?`${p.sel.lat.toFixed(5)}, ${p.sel.lng.toFixed(5)} (±${Math.round(p.sel.accuracy_m||0)} m)`:"No GPS"}{p.sel.highway?` · ${p.sel.highway} ${p.sel.milepost||""}`:""}</p>
          <p><b>Need:</b> {[...ISSUES,...PASSENGER_SERVICES].find((x:any)=>x.id===p.sel.issue_type)?.label||"Not picked yet"} {p.sel.has_trailer?"· attached trailer":""}</p>
          <p><b>Responder:</b> {p.sel.vendors?.company_name||"Unassigned"}</p>
          <p><b>Dispatch fee:</b> {p.sel.dispatch_fee_status} <span className="text-slate-400">(Stripe {p.integrations.stripe?"connected":"not connected"})</span></p>
          {p.sel.driver_phone&&<p><a className="text-[#2563EB]" href={`tel:${p.sel.driver_phone}`}>Call driver</a></p>}
        </div>
        {!p.readOnly&&<div className="flex flex-wrap gap-2">
          {p.sel.status==="sos_received"&&<Btn onClick={()=>p.runDispatch(p.sel)}>Run automatic dispatch</Btn>}
          {INCIDENT_FLOW.slice(INCIDENT_FLOW.indexOf(p.sel.status)+1,INCIDENT_FLOW.indexOf(p.sel.status)+2).map((s:string)=><Btn key={s} color="navy" onClick={()=>p.advance(p.sel,s)}>Move to {STATUS_LABEL[s]}</Btn>)}
        </div>}
        {p.ests?.length>0&&<div><h3 className="font-bold text-sm">Estimates</h3>{p.ests.map((e:any)=><div key={e.id} className="flex justify-between text-sm border-b py-1.5"><span>{e.description} — {money(e.amount)}</span>{e.approval_status==="awaiting_dispatcher"?<span className="flex gap-1">{!p.readOnly&&<><Btn onClick={()=>p.decideEst(e,true)}>Approve</Btn><Btn color="ghost" onClick={()=>p.decideEst(e,false)}>Decline</Btn></>}<Badge tone="amber">awaiting</Badge></span>:<Badge tone={e.approval_status==="approved"?"green":"slate"}>{e.approval_status}</Badge>}</div>)}</div>}
        {!p.readOnly&&p.sel.status!=="cleared"&&<div className="border-t pt-3"><p className={labelCls}>Record vendor payment (carrier → vendor, outside VelozOS)</p>
          <div className="grid grid-cols-3 gap-2"><select className={inputCls} value={pay.method} onChange={e=>setPay({...pay,method:e.target.value})}><option>EFS</option><option>Comchek</option><option>ACH</option><option>Card</option><option>Cash</option></select><input className={inputCls} placeholder="Amount" value={pay.amount} onChange={e=>setPay({...pay,amount:e.target.value})}/><input className={inputCls} placeholder="Reference" value={pay.reference} onChange={e=>setPay({...pay,reference:e.target.value})}/></div>
          <Btn color="ghost" className="mt-2" onClick={async()=>{ const {error}=await sosData.from("vendor_payments").insert({incident_id:p.sel.id,vendor_id:p.sel.assigned_vendor_id,method:pay.method,amount:Number(pay.amount||0),reference:pay.reference}); p.setMsg(error?error.message:"Payment recorded as “Recorded by the carrier” (not verified)."); p.reload(); }}>Record payment</Btn></div>}
        <div><h3 className="font-bold text-sm mb-1">VelozOS Messages</h3><IncidentChat incidentId={p.sel.id}/></div>
        <div><h3 className="font-bold text-sm mb-1">Incident log</h3><ul className="text-xs text-slate-500 space-y-1 max-h-48 overflow-auto">{(p.logs||[]).map((l:any)=><li key={l.id}><b>{new Date(l.created_at).toLocaleTimeString()}</b> {l.actor}: {l.message}</li>)}</ul></div>
      </Card>:<Card className="p-5"><Empty>Select an incident to see details, dispatch, approvals and its log.</Empty></Card>}
    </div>
  </div>;
}
function PatrolForm({tenants,profile,reload,setMsg}:any){
  const [name,setName]=useState(""); const [area,setArea]=useState("");
  const myTenants=profile.role==="super_admin"?tenants:tenants.filter((t:any)=>t.id===profile.tenant_id);
  const [tid,setTid]=useState("");
  useEffect(()=>{ if(myTenants[0]&&!tid) setTid(myTenants[0].id); },[tenants]);
  return <form className="flex gap-2 mt-3 flex-wrap" onSubmit={async(e)=>{e.preventDefault();
    const t:any=myTenants.find((x:any)=>x.id===(tid||profile.tenant_id))||{};
    let lat:any=null,lng:any=null,geoNote="";
    if(area.trim()){ try{ const tok=(await sosData.auth.getSession()).data.session?.access_token||""; const r=await fetch("/api/geocode",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${tok}`},body:JSON.stringify({q:`${area.trim()}${t.state_code?`, ${t.state_code}`:""}`})}); const g:any=await r.json().catch(()=>({})); if(g?.ok){lat=g.lat;lng=g.lng;geoNote=` Pinned on the map at ${g.display_name}.`;} else geoNote=" Its area label could not be located, so it has no map pin yet."; }catch{ geoNote=" Its area label could not be located, so it has no map pin yet."; } }
    const {error}=await sosData.from("patrol_units").insert({tenant_id:tid||profile.tenant_id,name,area_label:area,status:"on_duty_available",lat,lng}); setMsg(error?error.message:`Patrol unit ${name} added.${geoNote}`); if(!error){setName("");setArea("");reload();}}}>
    <input className={`${inputCls} flex-1 min-w-[120px]`} placeholder="Unit name e.g. Unit 12" value={name} required onChange={e=>setName(e.target.value)}/>
    <input className={`${inputCls} flex-1 min-w-[120px]`} placeholder="Area label e.g. I-15 Las Vegas" value={area} onChange={e=>setArea(e.target.value)}/>
    {profile.role==="super_admin"&&<select className={inputCls} value={tid} onChange={e=>setTid(e.target.value)}>{myTenants.map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}
    <Btn type="submit" color="ghost">Add unit</Btn></form>;
}

function VendorsView({vendors,submissions,profile,reload,setMsg,rotations,tenant}:any){
  const [q,setQ]=useState(""); const [filter,setFilter]=useState("all"); const [tierFilter,setTierFilter]=useState("all"); const [identityNote,setIdentityNote]=useState<any>({});
  const [newV,setNewV]=useState<any>({company_name:"",phone:"",city:"",state:"",service:"heavy_duty_towing",vehicle_tier:"commercial",lat:"",lng:"",radius:50});
  const [csvMsg,setCsvMsg]=useState("");
  const tierOk=(v:any)=> tierFilter==="all" ? true : tierFilter==="light_duty" ? vehicleTierOf(v)!=="commercial" : vehicleTierOf(v)!=="light_duty";
  const list=vendors.filter((v:any)=>(filter==="all"||v.status===filter)&&tierOk(v)&&(v.company_name.toLowerCase().includes(q.toLowerCase())||(v.city||"").toLowerCase().includes(q.toLowerCase())));
  async function importCsv(file:File){
    setCsvMsg("Importing…");
    try{
      const text=await file.text();
      const rows:string[][]=[]; let row:string[]=[],cell="",quoted=false;
      for(let i=0;i<text.length;i++){ const ch=text[i],nx=text[i+1];
        if(quoted){ if(ch==='"'&&nx==='"'){cell+='"';i++;} else if(ch==='"'){quoted=false;} else cell+=ch; }
        else if(ch==='"'){quoted=true;} else if(ch===","){row.push(cell);cell="";} else if(ch==="\n"||ch==="\r"){ if(ch==="\r"&&nx==="\n")i++; row.push(cell);cell=""; if(row.some(c=>c.trim()!==""))rows.push(row); row=[]; } else cell+=ch; }
      if(cell!==""||row.length){row.push(cell); if(row.some(c=>c.trim()!==""))rows.push(row);}
      if(rows.length<2){ setCsvMsg("CSV needs a header row plus at least one vendor row."); return; }
      const head=rows[0].map(h=>h.trim().toLowerCase().replace(/\s+/g,"_"));
      const col=(names:string[])=>head.findIndex(h=>names.includes(h));
      const ci={name:col(["company_name","company","name"]),phone:col(["phone","dispatch_phone"]),city:col(["city"]),state:col(["state"]),zip:col(["zip"]),svc:col(["service_types","services","service","service_type"]),tier:col(["vehicle_tier","tier","network"]),radius:col(["coverage_radius_miles","radius","coverage_radius"]),lat:col(["lat","latitude"]),lng:col(["lng","lon","longitude"])};
      if(ci.name<0){ setCsvMsg("No company_name/company column found. Check the header row."); return; }
      const out:any[]=[]; let skipped=0;
      for(const r of rows.slice(1)){
        const name=(r[ci.name]||"").trim(); if(!name){skipped++;continue;}
        let svcs:string[]=[];
        if(ci.svc>=0){ const raw=r[ci.svc]||""; svcs=raw.split(/[;|]/).map(x=>x.trim()).filter(Boolean); if(svcs.length===1&&svcs[0].includes(",")) svcs=svcs[0].split(",").map(x=>x.trim()).filter(Boolean); if(!svcs.length&&raw.trim()) svcs=[raw.trim()]; }
        const tierRaw=ci.tier>=0?String(r[ci.tier]||"").trim().toLowerCase().replace(/[\s-]+/g,"_"):"";
        const tier=["commercial","light_duty","both"].includes(tierRaw)?tierRaw:inferVehicleTier(svcs);
        out.push({company_name:name,phone:ci.phone>=0?(r[ci.phone]||"").trim():"",city:ci.city>=0?(r[ci.city]||"").trim():"",state:ci.state>=0?(r[ci.state]||"").trim():"",zip:ci.zip>=0?(r[ci.zip]||"").trim():"",service_types:svcs,vehicle_tier:tier,coverage_radius_miles:ci.radius>=0?Number(r[ci.radius]||50):50,lat:ci.lat>=0&&r[ci.lat]?Number(r[ci.lat]):null,lng:ci.lng>=0&&r[ci.lng]?Number(r[ci.lng]):null,status:"imported"});
      }
      let added=0; const errs:string[]=[];
      for(let i=0;i<out.length;i+=100){ const {error,count}=await sosData.from("vendors").insert(out.slice(i,i+100),{count:"exact"}); if(error) errs.push(error.message); else added+=(count??out.slice(i,i+100).length); }
      // heavy-duty/diesel rows without an explicit tier were inferred commercial above; say so plainly
      setCsvMsg(`Imported ${added} vendor(s) as imported (dispatch fallback only, <=100 mi). ${skipped} row(s) skipped without a company name.${errs.length?" Errors: "+errs.join("; "):""} Tier comes from vehicle_tier when present, otherwise inferred from services (heavy-duty/diesel = commercial).`);
      reload();
    }catch(e:any){ setCsvMsg("Import failed: "+e.message); }
  }
  async function approve(sub:any,confirmed:boolean){ const r=await fetch("/api/vendor-approve",{method:"POST",headers:{Authorization:`Bearer ${(await sosData.auth.getSession()).data.session?.access_token}`,"Content-Type":"application/json"},body:JSON.stringify({submissionId:sub.id,action:"approve",identityConfirmed:confirmed||sub.identity_confirmed,note:identityNote[sub.id]||""})}); const j:any=await r.json(); setMsg(r.ok?"Vendor approved — rates locked.":j.error); if(r.ok) reload(); }
  async function askChanges(sub:any){ const r=await fetch("/api/vendor-approve",{method:"POST",headers:{Authorization:`Bearer ${(await sosData.auth.getSession()).data.session?.access_token}`,"Content-Type":"application/json"},body:JSON.stringify({submissionId:sub.id,action:"changes",note:identityNote[sub.id]||"Please update your submission."})}); const j:any=await r.json(); setMsg(r.ok?"Changes requested. Reopen link uses the submission's private code (see below).":j.error); if(r.ok) reload(); }
  return <div className="space-y-5">
    {profile.role==="super_admin"&&<Card className="p-5"><h2 className="font-extrabold text-[#0F172A]">Vendor review queue ({submissions.length} pending)</h2>
      {submissions.length===0&&<p className="text-sm text-slate-500 mt-2">Nothing pending. New registrations from the public link appear here.</p>}
      {submissions.map((s:any)=>{ const d=s.data||{}; const expWarn=d.coi_expiry&&new Date(d.coi_expiry)<new Date(Date.now()+30*864e5);
        return <div key={s.id} className="border-t mt-3 pt-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><p><b>{d.company_name}</b> · {d.city}, {d.state} · {s.vesn_id}</p><Badge tone={s.identity_confirmed?"green":"amber"}>{s.identity_confirmed?"Identity confirmed":"Call to confirm"}</Badge></div>
          <p className="text-slate-500 mt-1">Network: <b>{tierLabel(d.vehicle_tier||inferVehicleTier(d.service_types||[]))}</b> · Services: {(d.service_types||[]).join(", ")} · Coverage {d.coverage_radius_miles} mi (vendor-stated) · COI expires {d.coi_expiry}{expWarn?" — expires within 30 days":""} · Docs: {d.w9_path?"W-9 ✓":"W-9 missing"} / {d.coi_path?"Certificate ✓":"Certificate missing"}</p>
          <input className={`${inputCls} mt-2`} placeholder="HQ note / identity confirmation note (call recorded)" value={identityNote[s.id]||""} onChange={e=>setIdentityNote({...identityNote,[s.id]:e.target.value})}/>
          <label className="flex gap-2 mt-2"><input type="checkbox" checked={!!identityNote[s.id+"c"]} onChange={e=>setIdentityNote({...identityNote,[s.id+"c"]:e.target.checked})}/> I called the phone originally on file and confirmed this shop</label>
          <div className="flex gap-2 mt-2 flex-wrap"><Btn onClick={()=>approve(s,!!identityNote[s.id+"c"])}>Approve & lock rates</Btn><Btn color="ghost" onClick={()=>askChanges(s)}>Ask for changes</Btn>
          <a className="text-[#2563EB] text-sm underline self-center" href={`/register-vendor?code=${s.private_token}`} target="_blank" rel="noreferrer">Private reopen link</a></div>
        </div>; })}
    </Card>}
    <Card className="p-5">
      <div className="flex flex-wrap gap-2 items-center"><h2 className="font-extrabold text-[#0F172A] flex-1">VESN vendor directory</h2>
        <input className={`${inputCls} max-w-xs`} placeholder="Search company or city" value={q} onChange={e=>setQ(e.target.value)}/>
        <select className={inputCls} value={filter} onChange={e=>setFilter(e.target.value)} style={{width:"auto"}}><option value="all">All statuses</option><option value="approved">Approved</option><option value="imported">Imported</option><option value="pending_review">Pending</option><option value="suspended">Suspended</option></select></div>
      <div className="flex flex-wrap gap-2 mt-3 items-center"><span className="text-xs font-semibold text-slate-500">NETWORK:</span>
        {[["all","All networks"],["commercial","Commercial (Class 3–8)"],["light_duty","Light-duty (passenger)"]].map(([id,label])=><button key={id} type="button" onClick={()=>setTierFilter(id)} className={`px-3 py-1.5 rounded-md text-sm font-semibold border ${tierFilter===id?"bg-[#0F172A] text-white border-[#0F172A]":"bg-white text-slate-600 border-slate-300"}`}>{label}</button>)}
        <span className="text-xs text-slate-400">Shops serving both networks appear in both filters. Dispatch never crosses networks.</span></div>
      <div className="grid md:grid-cols-2 gap-2 mt-4">{list.map((v:any)=><div key={v.id} className="border border-slate-200 rounded-lg p-3 text-sm"><div className="flex justify-between"><b>{v.company_name}</b><Badge tone={v.status==="approved"?"green":v.status==="pending_review"?"amber":"slate"}>{v.status.replaceAll("_"," ")}</Badge></div><p className="text-slate-500"><b>{tierLabel(vehicleTierOf(v))}</b> · {v.city},{v.state} · {v.phone} · {(v.service_types||[]).join(", ")||"—"} · {v.coverage_radius_miles} mi</p><p className="text-xs text-slate-400">{v.vesn_id||""} {v.coi_expiry?`· COI to ${v.coi_expiry}`:""} {v.sms_consent?"· SMS consent ✓":"· no SMS consent (call)"}</p></div>)}</div>
      {!list.length&&<div className="mt-4"><Empty>No vendors match. Import one below or share the registration link.</Empty></div>}
      <p className="text-xs text-slate-400 mt-3">Public registration link: <code>/register-vendor</code> · With a shop ID: <code>/register-vendor?vendor_id=VESN-XXXX</code></p>
    </Card>
    <Card className="p-5"><h3 className="font-extrabold text-[#0F172A]">Add imported vendor (dispatcher entry)</h3>
      <p className="text-xs text-slate-500">Imported vendors are used only when no approved partner matches within 100 miles, and are texted only with recorded consent.</p>
      <form className="grid md:grid-cols-3 gap-2 mt-3" onSubmit={async(e)=>{e.preventDefault(); const {error}=await sosData.from("vendors").insert({company_name:newV.company_name,phone:newV.phone,city:newV.city,state:newV.state,service_types:[newV.service],vehicle_tier:newV.vehicle_tier,lat:newV.lat?Number(newV.lat):null,lng:newV.lng?Number(newV.lng):null,coverage_radius_miles:Number(newV.radius),status:"imported"}); setMsg(error?error.message:"Imported vendor added."); if(!error) reload();}}>
        <input className={inputCls} required placeholder="Company" value={newV.company_name} onChange={e=>setNewV({...newV,company_name:e.target.value})}/>
        <input className={inputCls} placeholder="Phone" value={newV.phone} onChange={e=>setNewV({...newV,phone:e.target.value})}/>
        <input className={inputCls} placeholder="City" value={newV.city} onChange={e=>setNewV({...newV,city:e.target.value})}/>
        <input className={inputCls} placeholder="State" value={newV.state} onChange={e=>setNewV({...newV,state:e.target.value})}/>
        <select className={inputCls} value={newV.service} onChange={e=>setNewV({...newV,service:e.target.value})}>{[...ISSUES,...PASSENGER_SERVICES.filter(x=>!ISSUES.some(i=>i.id===x.id))].map(i=><option key={i.id} value={i.id}>{i.label}</option>)}</select>
        <select className={inputCls} value={newV.vehicle_tier} onChange={e=>setNewV({...newV,vehicle_tier:e.target.value})}>{VEHICLE_TIERS.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>
        <input className={inputCls} placeholder="Radius miles" value={newV.radius} onChange={e=>setNewV({...newV,radius:e.target.value})}/>
        <input className={inputCls} placeholder="Latitude" value={newV.lat} onChange={e=>setNewV({...newV,lat:e.target.value})}/>
        <input className={inputCls} placeholder="Longitude" value={newV.lng} onChange={e=>setNewV({...newV,lng:e.target.value})}/>
        <Btn type="submit">Add imported</Btn></form>
    </Card>
    {profile.role==="super_admin"&&<Card className="p-5"><h3 className="font-extrabold text-[#0F172A]">Bulk import vendors (CSV, HQ)</h3>
      <p className="text-xs text-slate-500 mt-1">Columns: <code>company_name, phone, city, state, zip, service_types, vehicle_tier, coverage_radius_miles, lat, lng</code>. Separate multiple services with <code>;</code> inside the cell. Rows import as <b>imported</b> (fallback only) — heavy-duty/diesel rows are tagged Commercial, passenger-only rows Light-duty, mixed rows Both; an explicit <code>vehicle_tier</code> column wins. Existing imported records keep the tier set here.</p>
      <input type="file" accept=".csv,text/csv" className={`${inputCls} mt-3 max-w-md`} onChange={e=>{const f=e.target.files?.[0]; if(f) importCsv(f); e.target.value="";}}/>
      {csvMsg&&<p className="text-sm bg-slate-50 border border-slate-200 rounded-md p-3 mt-3">{csvMsg}</p>}
    </Card>}
  </div>;
}

function TenantsView({tenants,profiles,profile,tenant,reload,api,setMsg,setTab,provisionPrefill}:any){
  const [inv,setInv]=useState({email:"",role:"dispatcher",tenantId:tenant?.id||""}); const [lastLink,setLastLink]=useState("");
  const [newTenant,setNewTenant]=useState({name:"",type:"state_master",state_code:"TX"});
  useEffect(()=>{ if(provisionPrefill) setNewTenant({name:provisionPrefill.name||"",type:"state_master",state_code:provisionPrefill.state_code||"TX"}); },[provisionPrefill]);
  const editable=tenant;
  return <div className="space-y-5">
    <div className="grid md:grid-cols-2 gap-5">
      <Card className="p-5"><h2 className="font-extrabold text-[#0F172A]">Tenants you can see</h2>
        <ul className="mt-3 space-y-2 text-sm">{tenants.map((t:any)=><li key={t.id} className="flex justify-between border-b pb-2"><span><b>{t.name}</b> <span className="text-slate-400">({t.label||t.tenant_type})</span></span><Badge tone={t.status==="active"?"green":"amber"}>{t.status}</Badge></li>)}</ul>
        {profile.role==="super_admin"&&<form className="mt-4 space-y-2 border-t pt-3" onSubmit={async(e)=>{e.preventDefault(); const {error}=await sosData.from("tenants").insert({name:newTenant.name,tenant_type:newTenant.type,state_code:newTenant.state_code,status:"invited"}); setMsg(error?error.message:"Tenant created — invite its first admin below."); if(!error) reload();}}>
          <p className={labelCls}>New state / commercial tenant (HQ)</p>
          <input className={inputCls} required placeholder="Name" value={newTenant.name} onChange={e=>setNewTenant({...newTenant,name:e.target.value})}/>
          <input className={inputCls} placeholder="State code (e.g. TX)" maxLength={2} value={newTenant.state_code} onChange={e=>setNewTenant({...newTenant,state_code:e.target.value.toUpperCase()})}/>
          <select className={inputCls} value={newTenant.type} onChange={e=>setNewTenant({...newTenant,type:e.target.value})}><option value="state_master">State</option><option value="commercial">Commercial carrier</option></select>
          <Btn type="submit" color="ghost">Create tenant</Btn></form>}
        {["state_admin","super_admin"].includes(profile.role)&&<Btn className="mt-4" onClick={()=>setTab("County recovery")}>Add a county or city →</Btn>}
      </Card>
      <Card className="p-5"><h2 className="font-extrabold text-[#0F172A]">People & invitations</h2>
        <ul className="mt-3 space-y-1.5 text-sm max-h-56 overflow-auto">{profiles.map((p:any)=><li key={p.id} className="flex justify-between"><span>{p.display_name||p.email}</span><Badge>{p.role.replaceAll("_"," ")}{p.email_verified?"":" · email not verified"}</Badge></li>)}</ul>
        <form className="mt-4 space-y-2 border-t pt-3" onSubmit={async(e)=>{e.preventDefault(); try{ const j=await api("/api/create-invite",{email:inv.email,role:inv.role,tenantId:inv.tenantId||tenant?.id}); setLastLink(`${location.origin}${j.path}`); setMsg("Invite created. Copy the one-time link and send it yourself — email sending is not connected."); }catch(err:any){ setMsg(err.message);} }}>
          <p className={labelCls}>Invite a person (fixes role + tenant, expires in 7 days)</p>
          <input className={inputCls} required type="email" placeholder="Email" value={inv.email} onChange={e=>setInv({...inv,email:e.target.value})}/>
          <select className={inputCls} value={inv.role} onChange={e=>setInv({...inv,role:e.target.value})}><option value="dispatcher">Dispatcher</option><option value="driver">Driver</option><option value="county_admin">County admin</option><option value="state_admin">State admin</option><option value="vendor">Vendor</option></select>
          {profile.role==="super_admin"&&<select className={inputCls} value={inv.tenantId} onChange={e=>setInv({...inv,tenantId:e.target.value})}><option value="">Select tenant…</option>{tenants.map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}
          <Btn type="submit">Create invite link</Btn>
          {lastLink&&<p className="text-xs break-all bg-slate-50 border rounded-md p-2">{lastLink} <button type="button" className="underline" onClick={()=>navigator.clipboard?.writeText(lastLink)}>Copy</button></p>}
        </form>
      </Card>
    </div>
  </div>;
}

function BillingView({profile,tenant,tenants,incidents,counties,integrations,reload,setMsg,readOnly}:any){
  const [f,setF]=useState<any>(null); const t=f||tenant;
  useEffect(()=>{ if(tenant) setF({...tenant}); },[tenant?.id]);
  if(!t) return <Empty>Your billing contract appears here once HQ sets up your tenant.</Empty>;
  async function save(){ if(readOnly) return setMsg("Read-only."); const upd:any={billing_type:f.billing_type,flat_monthly:f.flat_monthly?Number(f.flat_monthly):null,base_monthly:f.base_monthly?Number(f.base_monthly):null,setup_fee:Number(f.setup_fee||0),payment_terms_days:Number(f.payment_terms_days||30),po_number:f.po_number||null}; if(profile.role==="super_admin") upd.per_county_fee_veloz=f.per_county_fee_veloz?Number(f.per_county_fee_veloz):null; const {error}=await sosData.from("tenants").update(upd).eq("id",t.id); setMsg(error?error.message:"Contract saved. Changes apply from the next invoice, with no part-month charge."); reload(); }
  const activeCounties=counties.filter((c:any)=>c.status==="active").length;
  const fees=incidents.filter((i:any)=>i.tenant_id===t.id);
  return <div className="grid md:grid-cols-2 gap-5">
    <Card className="p-5">
      <h2 className="font-extrabold text-[#0F172A]">{t.tenant_type==="commercial"?"Commercial billing — $0/month + $150 per incident":"State contract billing"}</h2>
      {!integrations.stripe&&<p className="bg-amber-50 border border-amber-300 text-amber-900 rounded-md p-3 text-sm mt-3">Stripe is not connected. Fees show as “Not due / Not charged” and nothing is charged or invoiced until the owner connects Stripe (test mode first).</p>}
      {t.tenant_type==="commercial"?<div className="text-sm mt-3 space-y-2"><p>Payment method: {t.default_payment_method?`${t.card_brand||"Card"} •••• ${t.card_last4}`:"<b>None on file</b> — add one on Stripe's secure form once connected. Saving a method records your agreement to the automatic $150/incident charge."}</p>
        <Btn color="ghost" disabled={!integrations.stripe} onClick={()=>setMsg("Stripe is not connected yet.")}>Save payment method with Stripe</Btn>
        <h3 className="font-bold pt-2">Incident fees</h3>{fees.length===0&&<p className="text-slate-400">No incidents yet.</p>}{fees.map((i:any)=><div key={i.id} className="flex justify-between border-b py-1.5"><span>{new Date(i.created_at).toLocaleDateString()} · {STATUS_LABEL[i.status]}</span><Badge tone="slate">$150 · {i.dispatch_fee_status}</Badge></div>)}
      </div>:<div className="mt-3 space-y-3 text-sm">
        <div><label className={labelCls}>Plan</label><select className={inputCls} disabled={readOnly||profile.role!=="super_admin"} value={f.billing_type||"flat_statewide"} onChange={e=>setF({...f,billing_type:e.target.value})}><option value="flat_statewide">Flat statewide</option><option value="base_plus_county">Base + per county</option></select></div>
        {f.billing_type==="base_plus_county"?<><div><label className={labelCls}>Monthly base ($)</label><input className={inputCls} value={f.base_monthly||""} disabled={readOnly||profile.role!=="super_admin"} onChange={e=>setF({...f,base_monthly:e.target.value})}/></div>
        <div><label className={labelCls}>VelozOS fee per active county ($)</label><input className={inputCls} value={f.per_county_fee_veloz||""} disabled={readOnly||profile.role!=="super_admin"} onChange={e=>setF({...f,per_county_fee_veloz:e.target.value})}/><p className="text-xs text-slate-400">Set by HQ. This is separate from what the state charges counties.</p></div></>
        :<div><label className={labelCls}>Flat monthly ($)</label><input className={inputCls} value={f.flat_monthly||""} disabled={readOnly||profile.role!=="super_admin"} onChange={e=>setF({...f,flat_monthly:e.target.value})}/></div>}
        <div className="grid grid-cols-2 gap-2"><div><label className={labelCls}>One-time setup fee ($)</label><input className={inputCls} value={f.setup_fee||""} disabled={readOnly} onChange={e=>setF({...f,setup_fee:e.target.value})}/></div>
        <div><label className={labelCls}>Payment terms (days)</label><input className={inputCls} value={f.payment_terms_days||30} disabled={readOnly} onChange={e=>setF({...f,payment_terms_days:e.target.value})}/></div></div>
        <div><label className={labelCls}>PO number</label><input className={inputCls} value={f.po_number||""} disabled={readOnly} onChange={e=>setF({...f,po_number:e.target.value})}/></div>
        <p className="bg-slate-50 rounded-md p-3">Current monthly total: <b>{money(stateCostFor(f,activeCounties))}</b> ({activeCounties} active counties, itemised on one state invoice). Late payment never cuts off emergency access.</p>
        <Btn onClick={save} disabled={readOnly}>Save contract</Btn>
        <Btn color="ghost" disabled={!integrations.stripe||f.setup_fee_invoiced} onClick={()=>setMsg("Stripe is not connected — no setup invoice was issued.")}>{f.setup_fee_invoiced?"Setup fee already invoiced":"Issue setup-fee invoice"}</Btn>
      </div>}
    </Card>
    <Card className="p-5"><h3 className="font-extrabold text-[#0F172A]">How vendor bills are paid</h3>
      <ul className="text-sm text-slate-600 list-disc pl-5 mt-2 space-y-1.5"><li>The carrier pays the vendor directly (EFS, Comchek, ACH, card or cash). VelozOS records it as “Recorded by the carrier” — never verified.</li><li>Optional in-app vendor payment runs Stripe-direct to the vendor's own Stripe account once the vendor passes Stripe identity checks and Stripe Connect is enabled — disputes come from the vendor's balance first.</li><li>A repair estimate awaiting $500-limit approval can't be paid through the app until approved.</li></ul>
      <h3 className="font-extrabold text-[#0F172A] mt-5">All incident fees in scope</h3>
      <ul className="text-sm mt-2 space-y-1">{incidents.slice(0,12).map((i:any)=><li key={i.id} className="flex justify-between border-b py-1"><span>{i.tenants?.name} · {new Date(i.created_at).toLocaleDateString()}</span><Badge>{i.dispatch_fee_status.replaceAll("_"," ")}</Badge></li>)}</ul>
    </Card>
  </div>;
}

function RecoveryView(p:any){
  const [payForm,setPayForm]=useState<any>({county:"",amount:"",reference:""});
  const [countyForm,setCountyForm]=useState<any>({name:"",county_admin_email:"",monthly_sub_rate:"",vesn_overflow_enabled:true,minLat:"",minLng:"",maxLat:"",maxLng:"",label:"County"});
  const [aidForm,setAidForm]=useState<any>({counties:[],reason:"",hours:12}); const [aidOpen,setAidOpen]=useState(false); const [inviteLink,setInviteLink]=useState("");
  const [reqForm,setReqForm]=useState<any>({fromCounty:"",toCounty:"",unit:"",incident:""});
  const monthPayments=p.payments.filter((x:any)=>String(x.for_month).startsWith(p.month));
  async function recordPayment(){ try{ await p.api("/api/create-county",{}).catch(()=>{}); }catch{} 
    const county=tenants_find(p.counties,payForm.county); if(!county) return p.setMsg("Choose a county first.");
    const stateId=p.stateTenant?.id; if(!stateId) return p.setMsg("State tenant required.");
    const {error}=await sosData.from("county_payments").insert({county_tenant_id:county.id,state_tenant_id:stateId,for_month:`${p.month}-01`,amount:Number(payForm.amount||0),reference:payForm.reference||null});
    p.setMsg(error?error.message:"Payment recorded — labelled “Recorded by the state”. VelozOS does not collect or verify it."); if(!error) p.reload(); }
  function tenants_find(list:any[],id:string){ return list.find((c:any)=>c.id===id); }
  async function createCounty(){ try{ const j=await p.api("/api/create-county",{...countyForm,monthly_sub_rate:Number(countyForm.monthly_sub_rate||0),corridor_bounds:{minLat:Number(countyForm.minLat),minLng:Number(countyForm.minLng),maxLat:Number(countyForm.maxLat),maxLng:Number(countyForm.maxLng)},stateTenantId:p.stateTenant?.id}); setInviteLink(`${location.origin}${j.invitePath}`); p.setMsg("County created as Invited. It becomes active (and billable from the next invoice) when its admin accepts. No email sender is connected, so copy and send the link yourself."); p.reload(); }catch(e:any){ p.setMsg(e.message);} }
  async function createAid(){ if(aidForm.counties.length<2) return p.setMsg("Choose at least two counties."); if(!aidForm.reason.trim()) return p.setMsg("A reason is required."); const ends=new Date(Date.now()+Number(aidForm.hours)*3600e3).toISOString(); const {error}=await sosData.from("mutual_aid_events").insert({state_tenant_id:p.stateTenant.id,county_tenant_ids:aidForm.counties,reason:aidForm.reason,ends_at:ends,created_by:null}); p.setMsg(error?error.message:`Mutual aid on until ${new Date(ends).toLocaleString()}.`); if(!error){ setAidOpen(false); p.reload(); } }
  const costIncrease = p.stateTenant?.billing_type==="base_plus_county" ? `VelozOS contract increases by ${money(p.stateTenant.per_county_fee_veloz||0)}/month from the next invoice once active.` : "No increase — flat statewide pricing.";
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end gap-3"><div className="flex-1 min-w-[240px]"><h1 className="text-3xl font-extrabold text-[#0F172A]">{p.stateTenant?.name||"State"} county recovery</h1></div>
      <div><label className={labelCls}>Month</label><input type="month" className={inputCls} value={p.month} onChange={e=>p.setMonth(e.target.value)}/></div>
      <Btn onClick={()=>setAidOpen(v=>!v)} color="amber">Turn on mutual aid</Btn></div>
    <Card className="p-6">
      <div className="flex flex-wrap gap-6 items-end"><div><p className="text-6xl font-black text-[#0F172A] leading-none">{p.rec.pct==null?"—":`${p.rec.pct}%`}</p><p className="text-sm text-slate-500 mt-1">of this month's cost recovered · {p.rec.label}</p></div>
      <div className="flex-1 min-w-[200px]"><div className="h-3 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-[#15803D]" style={{width:`${Math.min(100,p.rec.pct||0)}%`}}/></div>
      <div className="grid grid-cols-3 gap-3 mt-4 text-sm"><div>State cost<br/><b className="text-lg">{money(p.cost)}</b></div><div>Received from counties<br/><b className="text-lg">{money(p.received)}</b></div><div>Active counties<br/><b className="text-lg">{p.counties.filter((c:any)=>c.status==="active").length}</b></div></div></div></div>
      <p className="text-xs text-slate-400 mt-3">Percentage uses money actually received for the selected month. The one-time setup fee is excluded. Past months keep their historical cost and rates.</p>
    </Card>
    {aidOpen&&<Card className="p-5 border-amber-300"><h3 className="font-extrabold text-[#0F172A]">Turn on mutual aid</h3>
      <div className="grid md:grid-cols-3 gap-3 mt-3">
        <div><span className={labelCls}>Counties (at least 2)</span>{p.counties.map((c:any)=><label key={c.id} className="flex gap-2 text-sm"><input type="checkbox" checked={aidForm.counties.includes(c.id)} onChange={e=>setAidForm({...aidForm,counties:e.target.checked?[...aidForm.counties,c.id]:aidForm.counties.filter((x:string)=>x!==c.id)})}/>{c.name}</label>)}</div>
        <div><label className={labelCls}>Reason</label><input className={inputCls} value={aidForm.reason} onChange={e=>setAidForm({...aidForm,reason:e.target.value})} placeholder="e.g. Multi-vehicle crash, I-35 pileup"/></div>
        <div><label className={labelCls}>Duration</label><select className={inputCls} value={aidForm.hours} onChange={e=>setAidForm({...aidForm,hours:e.target.value})}><option value={4}>4 hours</option><option value={12}>12 hours</option><option value={24}>24 hours</option></select></div>
      </div>
      <p className="text-xs text-slate-500 mt-2">Participants share on-duty patrol units only — not incidents, drivers, vendors or billing. Ends automatically; this never replaces 911 or legal agreements. Corridor areas are working areas, not legal boundaries.</p>
      <Btn color="amber" className="mt-3" onClick={createAid}>Confirm mutual aid</Btn></Card>}
    {p.aids.filter((a:any)=>a.active&&new Date(a.ends_at)>new Date()).map((a:any)=><p key={a.id} className="bg-amber-50 border border-amber-300 rounded-lg px-4 py-3 text-sm flex justify-between"><span><b>Mutual aid active</b> until {new Date(a.ends_at).toLocaleString()} — {a.reason} ({(a.county_tenant_ids||[]).length} counties)</span><button className="underline" onClick={async()=>{await sosData.from("mutual_aid_events").update({active:false}).eq("id",a.id); p.reload();}}>End now</button></p>)}
    <Card className="p-0 overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-3">County</th><th>Active patrols</th><th>Cleared, 30 days</th><th>Monthly rate (state → county)</th><th>Mutual aid</th><th>Command Center</th></tr></thead>
      <tbody>{p.counties.map((c:any)=>{ const got=monthPayments.filter((x:any)=>x.county_tenant_id===c.id).reduce((acc:any,x:any)=>acc+Number(x.amount),0); const aid=p.aids.find((a:any)=>a.active&&new Date(a.ends_at)>new Date()&&(a.county_tenant_ids||[]).includes(c.id));
        return <tr key={c.id} className="border-t"><td className="p-3 font-semibold">{c.name} <span className={`text-xs ${c.status==="active"?"text-green-700":"text-amber-700"}`}>({c.status})</span><br/><span className="text-xs font-normal text-slate-400">VelozOS fee {money(p.stateTenant?.per_county_fee_veloz||0)}/mo · overflow {c.vesn_overflow_enabled?"on":"off"}</span></td>
        <td>{p.patrols.filter((u:any)=>u.tenant_id===c.id&&u.status!=="off_duty").length}</td>
        <td>{p.incidents.filter((i:any)=>i.tenant_id===c.id&&i.status==="cleared"&&i.cleared_at&&new Date(i.cleared_at)>new Date(Date.now()-30*864e5)).length}</td>
        <td>{money(c.monthly_sub_rate)} {got>0?<Badge tone="green">Received {money(got)}</Badge>:<span className="text-slate-400 text-xs">not recorded</span>}</td>
        <td>{aid?<span className="text-amber-700 font-semibold">Until {new Date(aid.ends_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</span>:"—"}</td>
        <td><Btn color="ghost" onClick={()=>p.setInspectId(c.id)}>Inspect</Btn></td></tr>; })}</tbody></table>
      {p.counties.length===0&&<div className="p-5"><Empty>No counties yet — add your first below.</Empty></div>}
    </Card>
    <div className="grid md:grid-cols-2 gap-5">
      <Card className="p-5"><h3 className="font-extrabold text-[#0F172A]">Record a county payment</h3><p className="text-xs text-slate-400">States collect from counties themselves; VelozOS never collects or verifies this money.</p>
        <div className="space-y-2 mt-3"><select className={inputCls} value={payForm.county} onChange={e=>setPayForm({...payForm,county:e.target.value})}><option value="">Choose county…</option>{p.counties.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input className={inputCls} placeholder="Amount received ($)" value={payForm.amount} onChange={e=>setPayForm({...payForm,amount:e.target.value})}/>
        <input className={inputCls} placeholder="Reference (optional)" value={payForm.reference} onChange={e=>setPayForm({...payForm,reference:e.target.value})}/>
        <Btn onClick={recordPayment}>Record received payment</Btn></div>
        <ul className="text-xs text-slate-500 mt-3 space-y-1">{monthPayments.map((x:any)=><li key={x.id}>{new Date(x.for_month).toLocaleDateString([],{month:"short",year:"numeric"})}: {money(x.amount)} · {x.label} {x.reference?`· ${x.reference}`:""}</li>)}</ul>
      </Card>
      <Card className="p-5"><h3 className="font-extrabold text-[#0F172A]">Add a county or city</h3><p className="text-xs text-slate-400">Cost check: {costIncrease} Bounds overlap sibling counties = warning, not a block.</p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <input className={inputCls} placeholder="Name e.g. Hays County" value={countyForm.name} onChange={e=>setCountyForm({...countyForm,name:e.target.value})}/>
          <input className={inputCls} placeholder="County admin email" value={countyForm.county_admin_email} onChange={e=>setCountyForm({...countyForm,county_admin_email:e.target.value})}/>
          <input className={inputCls} placeholder="Min latitude" value={countyForm.minLat} onChange={e=>setCountyForm({...countyForm,minLat:e.target.value})}/>
          <input className={inputCls} placeholder="Min longitude" value={countyForm.minLng} onChange={e=>setCountyForm({...countyForm,minLng:e.target.value})}/>
          <input className={inputCls} placeholder="Max latitude" value={countyForm.maxLat} onChange={e=>setCountyForm({...countyForm,maxLat:e.target.value})}/>
          <input className={inputCls} placeholder="Max longitude" value={countyForm.maxLng} onChange={e=>setCountyForm({...countyForm,maxLng:e.target.value})}/>
          <input className={inputCls} placeholder="State charges county /mo ($)" value={countyForm.monthly_sub_rate} onChange={e=>setCountyForm({...countyForm,monthly_sub_rate:e.target.value})}/>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={countyForm.vesn_overflow_enabled} onChange={e=>setCountyForm({...countyForm,vesn_overflow_enabled:e.target.checked})}/> VESN overflow on</label>
        </div>
        <Btn className="mt-3" onClick={createCounty}>Create county & invite link</Btn>
        {inviteLink&&<p className="text-xs break-all bg-slate-50 border rounded-md p-2 mt-3">{inviteLink} <button className="underline" onClick={()=>navigator.clipboard?.writeText(inviteLink)}>Copy</button></p>}
      </Card>
    </div>
  </div>;
}
