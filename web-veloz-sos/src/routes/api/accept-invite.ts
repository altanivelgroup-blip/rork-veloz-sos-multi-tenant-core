import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/accept-invite")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  const {data:inv}=await s.from("invites").select("*").eq("token",String(b.token||"")).maybeSingle();
  if(!inv) return json({error:"Invite not found"},404);
  if(inv.accepted_at) return json({error:"This invite was already used"},409);
  if(new Date(inv.expires_at)<new Date()) return json({error:"This invite has expired"},410);
  const {error}=await s.from("profiles").upsert({id:user.id,email:user.email,display_name:b.displayName||null,role:inv.role,tenant_id:inv.tenant_id,vendor_id:inv.vendor_id||null,email_verified:true});
  if(error) return json({error:error.message},500);
  await s.from("invites").update({accepted_at:new Date().toISOString()}).eq("id",inv.id);
  if(inv.tenant_id) await s.from("tenants").update({status:"active"}).eq("id",inv.tenant_id).eq("status","invited");
  return json({ok:true,role:inv.role,tenant_id:inv.tenant_id});
}}}})
