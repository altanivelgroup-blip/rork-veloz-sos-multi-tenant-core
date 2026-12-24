import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/setup-super")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const s=serviceClient(); const {count}=await s.from("profiles").select("*",{count:"exact",head:true}).eq("role","super_admin");
  if((count||0)>0) return json({error:"HQ admin already exists"},409);
  const b:any=await request.json().catch(()=>({}));
  const {error}=await s.from("profiles").upsert({id:user.id,email:user.email,display_name:b.displayName||"HQ Admin",role:"super_admin",tenant_id:null,email_verified:true});
  if(error) return json({error:error.message},500);
  return json({ok:true});
}}}})
