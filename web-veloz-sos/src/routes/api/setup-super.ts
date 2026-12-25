import {ensureFounder} from "@/server/sos-store";
import {createFileRoute} from "@tanstack/react-router";
import {authedUser,json,profileOf,serviceClient} from "@/server/db";
export const Route=createFileRoute("/api/setup-super")({server:{handlers:{POST:async({request})=>{try{const user=await authedUser(request);if(!user)return json({error:"Sign in required"},401);const p=await ensureFounder(user);return p?json({ok:true}):json({error:"Founder access is not authorized"},403);}catch(e:any){return json({error:e.message},400);}}}}});
