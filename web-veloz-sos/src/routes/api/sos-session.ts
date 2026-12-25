import {createFileRoute} from "@tanstack/react-router";
import {authedUser,json} from "@/server/db";
import {actorOf,ensureFounder,getRecord} from "@/server/sos-store";
import {sosFirestore} from "@/server/firebase-admin";
export const Route=createFileRoute("/api/sos-session")({server:{handlers:{POST:async({request})=>{
 try{const u=await authedUser(request);if(!u)return json({error:"Sign in required"},401);const db=sosFirestore();let {profile}=await actorOf(db,u.id);if(!profile)profile=await ensureFounder(u,db);const tenant=profile?.tenant_id?await getRecord(db,"tenants",profile.tenant_id):null;return json({profile,tenant});}
 catch{return json({error:"SOS Firebase server configuration or connection unavailable"},503);}
}}}});
