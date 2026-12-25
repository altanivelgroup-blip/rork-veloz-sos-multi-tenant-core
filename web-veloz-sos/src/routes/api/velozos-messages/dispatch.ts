import {actorOf} from "@/server/sos-store";
import {seesIncident} from "@/server/sos-policy";
import {sosFirestore} from "@/server/firebase-admin";
import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";
import { runDispatch } from "@/server/dispatch";
// Internal VelozOS native messaging dispatch endpoint: matches vendors and posts
// structured offers to velozos_messages (in-app push thread; SMS fallback only
// for unverified imported vendors, and only once Twilio is connected).
export const Route = createFileRoute("/api/velozos-messages/dispatch")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  const {data:inc}=await s.from("incidents").select("*").eq("id",String(b.incidentId||"")).maybeSingle();
  if(!inc) return json({error:"Incident not found"},404);
  const actor=await actorOf(sosFirestore(),user.id);if(!actor.profile||!seesIncident(actor,inc))return json({error:"Not allowed"},403);
  if(inc.status!=="sos_received")return json({error:"Incident already dispatched"},409);
  const r:any=await runDispatch(s,inc,b.round);
  if(r.error) return json({error:r.error},r.status||400);
  return json({ok:true, ...r});
}}}})
