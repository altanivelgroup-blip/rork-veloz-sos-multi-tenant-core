import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, profileOf, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/create-invite")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const prof:any=await profileOf(user.id); if(!prof) return json({error:"No profile"},403);
  const b:any=await request.json().catch(()=>({})); const tenantId=b.tenantId||prof.tenant_id; const role=b.role||"dispatcher";
  const {data:t}=await serviceClient().from("tenants").select("*").eq("id",tenantId).maybeSingle();
  if(!t||t.status==="suspended"||!/^\S+@\S+\.\S+$/.test(String(b.email||"")))return json({error:"Valid tenant and email required"},400);
  const scoped=prof.tenant_id===tenantId||(prof.role==="state_admin"&&t.parent_tenant_id===prof.tenant_id);
  const allowed=prof.role==="super_admin"||(scoped&&["state_admin","county_admin","dispatcher"].includes(prof.role)&&["dispatcher","driver","vendor"].includes(role))||(prof.role==="state_admin"&&scoped&&role==="county_admin"&&t.tenant_type==="county_sub");
  if(role==="state_admin"&&t.tenant_type!=="state_master"||role==="county_admin"&&t.tenant_type!=="county_sub")return json({error:"Role does not match tenant"},400);
  if(!allowed) return json({error:"Not allowed for that tenant"},403);
  if(!["dispatcher","driver","county_admin","state_admin","vendor"].includes(role)) return json({error:"Invalid role"},400);
  const s=serviceClient();
  const {data,error}=await s.from("invites").insert({email:b.email||null,role,tenant_id:tenantId,vendor_id:b.vendorId||null,created_by:user.id}).select("*").single();
  if(error) return json({error:error.message},500);
  return json({invite:data, path:`/hq/command-center?invite=${data.token}`});
}}}})
