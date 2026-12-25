import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";

async function canSee(s:any, profile:any, inc:any){
  if(!profile) return false;
  if(profile.role==="super_admin") return true;
  if(inc.driver_id===profile.id) return true;
  if(profile.vendor_id&&inc.assigned_vendor_id===profile.vendor_id) return true;
  if(["state_admin","county_admin","dispatcher"].includes(profile.role)&&profile.tenant_id&&profile.tenant_id===inc.tenant_id) return true;
  if(profile.role==="state_admin"&&profile.tenant_id){
    const {data:t}=await s.from("tenants").select("parent_tenant_id").eq("id",inc.tenant_id).maybeSingle();
    if(t?.parent_tenant_id===profile.tenant_id) return true;
  }
  return false;
}
async function fetchThread(s:any, incidentId:string){
  const {data,error}=await s.from("velozos_messages").select("*").eq("incident_id",incidentId).order("created_at");
  if(error) throw new Error(error.message);
  return data||[];
}
export const Route = createFileRoute("/api/incident-chat")({ server:{ handlers:{
  GET: async({request})=>{
    const url=new URL(request.url); const incidentId=String(url.searchParams.get("incidentId")||""); const token=String(url.searchParams.get("token")||"");
    const s=serviceClient();
    const {data:inc}=await s.from("incidents").select("*").eq("id",incidentId).maybeSingle();
    if(!inc) return json({error:"Incident not found"},404);
    let messages:any[]=[]; let me="";
    if(token){
      const {data:d}=await s.from("dispatches").select("*,vendors(company_name)").eq("token",token).maybeSingle();
      if(!d||d.incident_id!==incidentId) return json({error:"Invalid dispatch link"},403);
      me=d.vendors?.company_name||"Vendor";
      const all=await fetchThread(s,incidentId);
      messages=all.filter((m:any)=>(d.status==="accepted"&&(m.kind==="chat"||m.kind==="system"))||(m.kind==="dispatch_offer"&&m.dispatch_id===d.id)||(m.kind==="filled_notice"&&m.vendor_id===d.vendor_id));
      return json({messages,me,accepted:!!d.accepted_at});
    }
    const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
    const {data:profile}=await s.from("profiles").select("*").eq("id",user.id).maybeSingle();
    if(!await canSee(s,profile,inc)) return json({error:"You do not have access to this incident thread"},403);
    messages=await fetchThread(s,incidentId);
    me=profile?.display_name||profile?.email||"You";
    return json({messages,me});
  },
  POST: async({request})=>{
    const b:any=await request.json().catch(()=>({})); const s=serviceClient();
    const incidentId=String(b.incidentId||""); const body=String(b.body||"").trim();
    if(!body) return json({error:"Message is empty"},400);
    const {data:inc}=await s.from("incidents").select("*").eq("id",incidentId).maybeSingle();
    if(!inc) return json({error:"Incident not found"},404);
    let senderLabel=""; let senderProfileId=null; let vendorId=null;
    if(b.token){
      const {data:d}=await s.from("dispatches").select("*,vendors(company_name)").eq("token",String(b.token)).maybeSingle();
      if(!d||d.incident_id!==incidentId) return json({error:"Invalid dispatch link"},403);
      if(d.status!=="accepted"||!d.accepted_at) return json({error:"Chat opens after you accept the job"},400);
      senderLabel=d.vendors?.company_name||"Vendor"; vendorId=d.vendor_id;
    } else {
      const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
      const {data:profile}=await s.from("profiles").select("*").eq("id",user.id).maybeSingle();
      if(!await canSee(s,profile,inc)) return json({error:"You do not have access to this incident thread"},403);
      senderLabel=profile?.display_name||profile?.email||"Team"; senderProfileId=profile?.id||null;
      if(profile?.vendor_id) vendorId=profile.vendor_id;
    }
    const {data,error}=await s.from("velozos_messages").insert({incident_id:incidentId,kind:"chat",channel:"in_app",sender_label:senderLabel,sender_profile_id:senderProfileId,vendor_id:vendorId,body:body.slice(0,2000),payload:{}}).select("*").single();
    if(error) return json({error:error.message},500);
    return json({message:data});
  }
}}})
