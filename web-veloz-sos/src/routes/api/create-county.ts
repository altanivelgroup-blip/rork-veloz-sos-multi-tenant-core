import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, profileOf, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/create-county")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const prof:any=await profileOf(user.id); if(!prof||!["state_admin","super_admin"].includes(prof.role)) return json({error:"Only a state admin can add a county"},403);
  const b:any=await request.json().catch(()=>({}));
  if(!b.name||!b.county_admin_email) return json({error:"Name and county admin email are required"},400);
  const bd=b.corridor_bounds; if(!bd||![bd.minLat,bd.minLng,bd.maxLat,bd.maxLng].every((v:any)=>Number.isFinite(Number(v)))) return json({error:"Valid corridor bounds are required"},400);
  if(Number(bd.minLat)>=Number(bd.maxLat)||Number(bd.minLng)>=Number(bd.maxLng)) return json({error:"Corridor bounds must be valid (min below max)"},400);
  const stateId = prof.role==="super_admin" ? b.stateTenantId : prof.tenant_id;
  if(!stateId) return json({error:"State tenant required"},400);
  const s=serviceClient();
  const {data:state}=await s.from("tenants").select("*").eq("id",stateId).maybeSingle();if(!state||state.tenant_type!=="state_master"||state.status==="suspended")return json({error:"Invalid state tenant"},400);
  const {data:tenant,error}=await s.from("tenants").insert({name:b.name,tenant_type:"county_sub",parent_tenant_id:stateId,status:"invited",label:b.label||"County",corridor_bounds:bd,monthly_sub_rate:Math.max(0,Number(b.monthly_sub_rate||0)),vesn_overflow_enabled:!!b.vesn_overflow_enabled}).select("*").single();
  if(error) return json({error:error.message},500);
  const {data:inv,error:iErr}=await s.from("invites").insert({email:b.county_admin_email,role:"county_admin",tenant_id:tenant.id,created_by:user.id}).select("*").single();
  if(iErr){ await s.from("tenants").delete().eq("id",tenant.id); return json({error:iErr.message},500); }
  return json({tenant, invite:inv, invitePath:`/hq/command-center?invite=${inv.token}`});
}}}})
