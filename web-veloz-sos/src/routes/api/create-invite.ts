import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, profileOf, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/create-invite")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const prof:any=await profileOf(user.id); if(!prof) return json({error:"No profile"},403);
  const b:any=await request.json().catch(()=>({})); const tenantId=b.tenantId||prof.tenant_id; const role=b.role||"dispatcher";
  const allowed = prof.role==="super_admin" || (prof.tenant_id===tenantId) || (prof.role==="state_admin");
  if(!allowed) return json({error:"Not allowed for that tenant"},403);
  if(!["dispatcher","driver","county_admin","state_admin","vendor"].includes(role)) return json({error:"Invalid role"},400);
  const s=serviceClient();
  const {data,error}=await s.from("invites").insert({email:b.email||null,role,tenant_id:tenantId,vendor_id:b.vendorId||null,created_by:user.id}).select("*").single();
  if(error) return json({error:error.message},500);
  return json({invite:data, path:`/sign-in?invite=${data.token}`});
}}}})
