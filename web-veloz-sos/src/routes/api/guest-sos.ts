import { createFileRoute } from "@tanstack/react-router";
import { json, serviceClient } from "@/server/db";
import { runDispatch } from "@/server/dispatch";
// Quick Guest SOS: phone number only (SMS verification is NOT connected — numbers
// stay phone_verified=false and are labelled unverified everywhere they appear).
async function ensureGuestTenant(s:any){
  const {data}=await s.from("tenants").select("id").eq("label","guest_drivers").maybeSingle();
  if(data) return data.id;
  const {data:t,error}=await s.from("tenants").upsert({id:"guest_drivers",name:"Guest SOS drivers",tenant_type:"commercial",status:"active",label:"guest_drivers"}).select("id").single();
  if(error) throw new Error(error.message);
  return t.id;
}
const validId=(id:any)=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
export const Route = createFileRoute("/api/guest-sos")({ server:{ handlers:{ POST: async({request})=>{
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  try{
    if(b.action==="update"||b.action==="status"){
      if(!validId(b.clientId))return json({error:"Invalid SOS id"},400);
      const {data:inc}=await s.from("incidents").select("*").eq("client_id",String(b.clientId||"")).maybeSingle();
      if(!inc||inc.driver_id!==null||inc.tenant_id!=="guest_drivers") return json({error:"Guest SOS not found"},404);
      if(b.action==="status"){const {data:vendor}=inc.assigned_vendor_id?await s.from("vendors").select("company_name,phone").eq("id",inc.assigned_vendor_id).maybeSingle():{data:null};return json({incident:inc,vendor});}
      if(inc.status!=="sos_received")return json({error:"Incident already dispatched"},409);
      const upd:any={}; if(b.issue_type) upd.issue_type=b.issue_type; if(b.has_trailer!=null) upd.has_trailer=!!b.has_trailer;
      const {data:updated,error}=await s.from("incidents").update(upd).eq("id",inc.id).select("*").single();
      if(error) return json({error:error.message},500);
      let dispatch:any=null;
      if(upd.issue_type&&updated.lat!=null){ const r:any=await runDispatch(s,updated,1); if(!r.error) dispatch=r; }
      return json({incident:updated,dispatch});
    }
    const phone=String(b.phone||"").trim(); if(!phone) return json({error:"Phone number required for guest SOS"},400);
    const clientId=String(b.client_id||""); if(!validId(clientId)) return json({error:"Missing SOS id"},400);
    const tenantId=await ensureGuestTenant(s);
    const tier=b.driver_tier==="commercial"?"commercial":"consumer";
    const payload:any={ client_id:clientId, tenant_id:tenantId, driver_id:null, driver_name:"Guest driver", driver_phone:phone, phone_verified:false,
      driver_tier:tier, dispatch_fee_amount: tier==="commercial"?150:45,
      lat:b.lat??null, lng:b.lng??null, accuracy_m:b.accuracy_m??null, heading_deg:b.heading_deg??null, speed_mps:b.speed_mps??null,
      captured_at:b.captured_at||new Date().toISOString(), gps_verified:b.lat!=null,
      highway:b.highway||null, milepost:b.milepost||null, issue_type:b.issue_type||null, has_trailer:b.has_trailer??null, status:"sos_received" };
    const {data,error}=await s.from("incidents").upsert(payload,{onConflict:"client_id"}).select("*").single();
    if(error) return json({error:error.message},500);
    let dispatch:any=null;
    if(data.issue_type&&data.lat!=null){ const r:any=await runDispatch(s,data,1); if(!r.error) dispatch=r; }
    return json({incident:data,dispatch});
  }catch(e:any){ return json({error:e.message||"Guest SOS failed"},500); }
}}}})
