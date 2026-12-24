import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";
import { runDispatch } from "@/server/dispatch";
export const Route = createFileRoute("/api/dispatch-run")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  const {data:inc}=await s.from("incidents").select("*").eq("id",String(b.incidentId||"")).maybeSingle();
  if(!inc) return json({error:"Incident not found"},404);
  const r:any=await runDispatch(s,inc,b.round);
  if(r.error) return json({error:r.error},r.status||400);
  return json(r);
}}}})
