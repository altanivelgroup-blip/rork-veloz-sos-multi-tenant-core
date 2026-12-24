import { useCallback, useEffect, useState } from "react";
import { Badge, Btn, Card, HeaderBar, inputCls, labelCls } from "./ui";
import { IncidentChat } from "./IncidentChat";
import { ISSUES, PASSENGER_SERVICES, STATUS_LABEL, money } from "@/lib/veloz-utils";

export function DispatchAccept({token}:{token:string}){
  const [data,setData]=useState<any>(null); const [err,setErr]=useState(""); const [eta,setEta]=useState(30); const [busy,setBusy]=useState(false);
  const [est,setEst]=useState({description:"",amount:""}); const [photo,setPhoto]=useState<File|null>(null); const [estMsg,setEstMsg]=useState("");
  const load=useCallback(async()=>{ try{ const r=await fetch(`/api/dispatch-link?token=${encodeURIComponent(token)}`); const j:any=await r.json(); if(!r.ok) throw new Error(j.error||"Link unavailable"); setData(j); }catch(e:any){ setErr(e.message); } },[token]);
  useEffect(()=>{ load(); },[load]);
  const accepted=data?.dispatch?.status==="accepted";
  async function act(body:any){ setBusy(true); try{ const r=await fetch(body.url||"/api/dispatch-accept",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body.payload)}); const j:any=await r.json(); if(!r.ok) throw new Error(j.error||"Failed"); await load(); }catch(e:any){ setErr(e.message); } finally{ setBusy(false); } }
  async function submitEstimate(){ setEstMsg(""); setBusy(true); try{ const fd=new FormData(); fd.set("token",token); fd.set("description",est.description); fd.set("amount",est.amount); if(photo) fd.set("photo",photo); const r=await fetch("/api/estimate",{method:"POST",body:fd}); const j:any=await r.json(); if(!r.ok) throw new Error(j.error); setEstMsg(`Estimate recorded. Running total on this incident: ${money(j.total)}${j.estimate.approval_status==="awaiting_dispatcher"?" — awaiting dispatcher approval":""}`); setEst({description:"",amount:""}); setPhoto(null); await load(); }catch(e:any){ setEstMsg(e.message);} finally{ setBusy(false);} }

  const issue=[...ISSUES,...PASSENGER_SERVICES].find(i=>i.id===data?.incident?.issue_type);
  return <div className="min-h-screen bg-[#F3F5F9]"><HeaderBar right={<span className="text-sm text-slate-300">Dispatch link</span>} />
  <main className="max-w-xl mx-auto px-4 py-6 space-y-4">
    {err&&<Card className="p-6 text-center"><p className="text-red-700 font-semibold">{err}</p><p className="text-sm text-slate-500 mt-1">If this is urgent, call dispatch.</p></Card>}
    {!data&&!err&&<p className="text-center text-slate-500">Loading job…</p>}
    {data&&data.filled&&!accepted&&<Card className="p-6 text-center"><h1 className="text-2xl font-extrabold text-[#0F172A]">This job is filled</h1><p className="text-sm text-slate-600 mt-1">Another vendor accepted first. Thank you.</p></Card>}
    {data&&data.expired&&!accepted&&<Card className="p-6 text-center"><h1 className="text-2xl font-extrabold text-[#0F172A]">This link has expired</h1><p className="text-sm text-slate-600 mt-1">Call dispatch for an updated link.</p></Card>}
    {data&&!data.filled&&<Card className="p-6">
      <div className="flex justify-between items-start"><div><h1 className="text-xl font-extrabold text-[#0F172A]">{data.vendor?.company_name||"Veloz SOS job"}</h1><p className="text-sm text-slate-600">{data.incident.highway||"Highway on file"} {data.incident.milepost||""}</p></div><Badge tone={accepted?"green":"amber"}>{accepted?"You accepted":"Offer"}</Badge></div>
      <dl className="grid grid-cols-2 gap-3 mt-4 text-sm">
        <div className="bg-slate-50 rounded-md p-3"><dt className="text-slate-400 text-xs">NEED</dt><dd className="font-semibold">{issue?.label||data.incident.issue_type}</dd></div>
        <div className="bg-slate-50 rounded-md p-3"><dt className="text-slate-400 text-xs">ATTACHED TRAILER</dt><dd className="font-semibold">{data.incident.has_trailer?"Yes":"No"}</dd></div>
        <div className="bg-slate-50 rounded-md p-3 col-span-2"><dt className="text-slate-400 text-xs">YOUR LOCKED RATES</dt><dd className="font-semibold">{data.vendor?.locked_rate_card?Object.entries(data.vendor.locked_rate_card).filter(([,v])=>v!=null&&v!=="").map(([k,v])=>`${k.replaceAll("_"," ")}: ${k.includes("pct")?v+"%":money(v)}`).join(" · ")||"Rate to be confirmed":"Rate to be confirmed"}</dd></div>
        <div className="bg-slate-50 rounded-md p-3 col-span-2"><dt className="text-slate-400 text-xs">STATUS</dt><dd className="font-semibold">{STATUS_LABEL[data.incident.status]||data.incident.status}{data.incident.eta_at&&<> · ETA {new Date(data.incident.eta_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</>}</dd></div>
      </dl>
      {!accepted?<><p className="text-xs text-slate-500 mt-3">Opening this page does not accept the job. Enter your arrival time and submit to accept.</p>
        <label className={labelCls}>Minutes until arrival</label><input className={inputCls} type="number" min={1} value={eta} onChange={e=>setEta(Number(e.target.value))}/>
        <Btn className="w-full mt-3 py-3" disabled={busy} onClick={()=>act({payload:{token,etaMinutes:eta}})}>Accept job — arrival in {eta} min</Btn>
        <p className="text-xs text-slate-400 mt-2">Reply STOP to opt out of texts.</p></>
      :<div className="mt-5 space-y-5">
        <div><p className="font-bold text-sm mb-2">Update status / ETA</p>
          <div className="flex flex-wrap gap-2">
            {["en_route","on_scene"].map(s=><Btn key={s} disabled={busy||data.incident.status===s} onClick={()=>act({url:"/api/dispatch-update",payload:{token,action:s}})}>{STATUS_LABEL[s]}</Btn>)}
            <Btn color="green" disabled={busy} onClick={()=>act({url:"/api/dispatch-update",payload:{token,action:"cleared"}})}>Mark cleared</Btn>
          </div>
          <div className="flex gap-2 mt-3 items-end"><div className="flex-1"><label className={labelCls}>New ETA (minutes)</label><input className={inputCls} type="number" value={eta} onChange={e=>setEta(Number(e.target.value))}/></div><Btn color="ghost" disabled={busy} onClick={()=>act({url:"/api/dispatch-update",payload:{token,action:"eta",etaMinutes:eta}})}>Update ETA</Btn></div>
        </div>
        <div className="border-t pt-4"><p className="font-bold text-sm">Send an estimate</p>
          <p className="text-xs text-slate-500">Repairs over $500 in total on this incident need dispatcher approval and a part photo.</p>
          <label className={labelCls}>Work description</label><input className={inputCls} value={est.description} onChange={e=>setEst({...est,description:e.target.value})} placeholder="e.g. Replace air compressor"/>
          <label className={labelCls}>Amount ($)</label><input className={inputCls} inputMode="decimal" value={est.amount} onChange={e=>setEst({...est,amount:e.target.value})}/>
          <label className={labelCls}>Part photo (required over $500)</label><input className={inputCls} type="file" accept="image/*" onChange={e=>setPhoto(e.target.files?.[0]||null)}/>
          <Btn className="mt-3" disabled={busy} onClick={submitEstimate}>Submit estimate</Btn>
          {estMsg&&<p className="text-sm mt-2">{estMsg}</p>}
        </div>
        <div>{(data.estimates||[]).map((e:any)=><div key={e.id} className="flex justify-between border-b py-2 text-sm"><span>{e.description}</span><span>{money(e.amount)} <Badge tone={e.approval_status==="approved"?"green":e.approval_status==="awaiting_dispatcher"?"amber":"slate"}>{e.approval_status.replaceAll("_"," ")}</Badge></span></div>)}</div>
        {data.incident?.id&&<IncidentChat incidentId={data.incident.id} token={token}/>}
      </div>}
    </Card>}
  </main></div>;
}
