import { createFileRoute } from "@tanstack/react-router";
import { json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/dispatch-update")({ server:{ handlers:{ POST: async({request})=>{
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  const {data:d}=await s.from("dispatches").select("*").eq("token",String(b.token||"")).maybeSingle();
  if(!d||d.status!=="accepted") return json({error:"This link is not the accepted job"},403);
  const {data:inc}=await s.from("incidents").select("*").eq("id",d.incident_id).maybeSingle(); if(!inc) return json({error:"Not found"},404);
  if(b.action==="eta"){ const eta=new Date(Date.now()+Number(b.etaMinutes||30)*60000).toISOString(); await s.from("incidents").update({eta_at:eta}).eq("id",inc.id); return json({ok:true}); }
  const flow=["sos_received","vendor_dispatched","en_route","on_scene","cleared"]; const cur=flow.indexOf(inc.status); const nxt=flow.indexOf(String(b.action||""));
  if(nxt<=cur) return json({error:"Status can only move forward"},400);
  if(b.action==="cleared"){ const {data:pend}=await s.from("estimates").select("id").eq("incident_id",inc.id).eq("approval_status","awaiting_dispatcher"); if(pend?.length) return json({error:"An estimate is awaiting dispatcher approval"},400); }
  const {error}=await s.from("incidents").update({status:b.action, cleared_at:b.action==="cleared"?new Date().toISOString():inc.cleared_at}).eq("id",inc.id);
  if(error) return json({error:error.message},500);
  await s.from("incident_logs").insert({incident_id:inc.id,actor:"Vendor",message:`Status updated to ${b.action}`});
  return json({ok:true});
}}}})
