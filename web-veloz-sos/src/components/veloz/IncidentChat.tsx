import { useCallback, useEffect, useRef, useState } from "react";
import { sosData } from "@/lib/sos-data";
import { Btn, inputCls } from "./ui";

// Live VelozOS incident thread: driver, assigned vendor, dispatcher and Command Center.
export function IncidentChat({incidentId,token}:{incidentId:string;token?:string}){
  const [messages,setMessages]=useState<any[]>([]); const [me,setMe]=useState(""); const [draft,setDraft]=useState(""); const [err,setErr]=useState(""); const [accepted,setAccepted]=useState(true);
  const load=useCallback(async()=>{
    try{
      const tk=(await sosData.auth.getSession()).data.session?.access_token||"";
      const q=new URLSearchParams({incidentId}); if(token) q.set("token",token);
      const r=await fetch(`/api/incident-chat?${q.toString()}`,{headers:tk?{Authorization:`Bearer ${tk}`}:{}});
      const j:any=await r.json(); if(!r.ok) throw new Error(j.error||"Chat unavailable");
      setMessages((j.messages||[]).filter((m:any)=>m.kind==="chat"||m.kind==="system")); setMe(j.me||""); if(j.accepted!=null) setAccepted(j.accepted);
    }catch(e:any){ setErr(e.message); }
  },[incidentId,token]);
  useEffect(()=>{ load(); const t=setInterval(load,6000); return ()=>clearInterval(t); },[load]);
  async function send(){
    const body=draft.trim(); if(!body) return; setDraft(""); setErr("");
    try{
      const tk=(await sosData.auth.getSession()).data.session?.access_token||"";
      const r=await fetch("/api/incident-chat",{method:"POST",headers:{"Content-Type":"application/json",...(tk?{Authorization:`Bearer ${tk}`}:{})},body:JSON.stringify({incidentId,token,body})});
      const j:any=await r.json(); if(!r.ok) throw new Error(j.error||"Could not send");
      setMessages(m=>[...m,j.message]);
    }catch(e:any){ setErr(e.message); }
  }
  return <div className="border border-slate-200 rounded-lg overflow-hidden">
    <div className="bg-[#0F172A] text-white px-4 py-2 text-sm font-bold">VelozOS Messages — incident thread</div>
    <div className="p-3 space-y-2 max-h-72 overflow-auto bg-white">
      {token&&!accepted&&<p className="text-xs text-slate-500">This chat thread opens as soon as you accept the job — driver, dispatcher and Command Center included.</p>}
      {!messages.length&&<p className="text-xs text-slate-400">No messages yet. Updates from the driver, vendor and dispatch appear here live.</p>}
      {messages.map((m:any)=> m.kind==="system"
        ? <p key={m.id} className="text-xs bg-blue-50 border border-blue-100 rounded-md px-2.5 py-1.5 text-blue-900">{m.body}</p>
        : <div key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.sender_label===me?"ml-auto bg-[#2563EB] text-white":"bg-slate-100 text-slate-800"}`}>
            <p className="text-[11px] font-semibold opacity-70">{m.sender_label} · {new Date(m.created_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}</p>
            <p>{m.body}</p>
          </div>)}
    </div>
    {err&&<p className="px-3 pb-1 text-xs text-red-700">{err}</p>}
    {(!token||accepted)&&<div className="flex gap-2 p-2 border-t bg-slate-50">
      <input className={inputCls} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Message this incident thread…" onKeyDown={e=>{ if(e.key==="Enter") send(); }}/>
      <Btn onClick={send}>Send</Btn>
    </div>}
  </div>;
}
