import {acceptInvite} from "@/server/sos-store";
import {createFileRoute} from "@tanstack/react-router";
import {authedUser,json,profileOf,serviceClient} from "@/server/db";
export const Route=createFileRoute("/api/accept-invite")({server:{handlers:{POST:async({request})=>{try{const user=await authedUser(request);if(!user)return json({error:"Sign in required"},401);const b=await request.json();const p=await acceptInvite(user,String(b.token||""),String(b.displayName||""));return json({ok:true,role:p.role,tenant_id:p.tenant_id});}catch(e:any){return json({error:e.message},400);}}}}});
