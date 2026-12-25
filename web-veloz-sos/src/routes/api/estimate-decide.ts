import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, profileOf, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/estimate-decide")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const prof:any=await profileOf(user.id); if(!prof) return json({error:"No profile"},403);
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  const {data:est}=await s.from("estimates").select("*,incidents(tenant_id)").eq("id",String(b.estimateId||"")).maybeSingle();
  if(!est) return json({error:"Estimate not found"},404);
  const tid=est.incidents?.tenant_id;
  const allowed = prof.role==="super_admin" || (["dispatcher","county_admin","state_admin"].includes(prof.role)&&prof.tenant_id===tid);
  if(!allowed) return json({error:"Only the incident tenant's dispatcher can decide"},403);
  if(est.approval_status!=="awaiting_dispatcher")return json({error:"Estimate already decided"},409);
  const status=b.approve?"approved":"declined";
  const notes=await s.from("estimates").update({approval_status:status,approved_by:user.id,approved_at:new Date().toISOString()}).eq("id",est.id).select("*").single();
  if(notes.error) return json({error:notes.error.message},500);
  await s.from("incident_logs").insert({incident_id:est.incident_id,actor:prof.email||prof.role,message:`Repair estimate ${status} ($${est.amount})`});
  return json({estimate:notes.data});
}}}})
