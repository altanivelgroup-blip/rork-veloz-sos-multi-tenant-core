import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/register-commercial")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const b:any=await request.json().catch(()=>({})); const company=String(b.companyName||"").trim(); if(!company) return json({error:"Company name required"},400);
  const s=serviceClient();
  const {data:tenant,error}=await s.from("tenants").insert({name:company,tenant_type:"commercial",status:"active"}).select("*").single();
  if(error) return json({error:error.message},500);
  const {error:pErr}=await s.from("profiles").upsert({id:user.id,email:user.email,display_name:b.displayName||null,role:"dispatcher",tenant_id:tenant.id,email_verified:false});
  if(pErr) return json({error:pErr.message},500);
  return json({tenant});
}}}})
