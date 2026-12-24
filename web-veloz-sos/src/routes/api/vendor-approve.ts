import { createFileRoute } from "@tanstack/react-router";
import { authedUser, capRateCard, json, profileOf, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/vendor-approve")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const prof:any=await profileOf(user.id); if(!prof||prof.role!=="super_admin") return json({error:"Only HQ can approve vendors"},403);
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  const {data:sub}=await s.from("vendor_submissions").select("*").eq("id",String(b.submissionId||"")).maybeSingle();
  if(!sub) return json({error:"Submission not found"},404);
  if(b.action==="changes"){
    await s.from("vendor_submissions").update({status:"changes_requested",hq_note:b.note||null}).eq("id",sub.id);
    return json({ok:true});
  }
  const d=sub.data||{};
  const identityOk = b.identityConfirmed===true || sub.identity_confirmed;
  if(!identityOk) return json({error:"Identity not confirmed. Call the phone originally on file and confirm before approving."},400);
  if(!d.w9_path||!d.coi_path) return json({error:"Documents missing"},400);
  if(!d.coi_expiry||new Date(d.coi_expiry)<=new Date()) return json({error:"Insurance certificate is expired"},400);
  const locked=capRateCard(d.locked_rate_card||{});
  const {error}=await s.from("vendors").update({company_name:d.company_name,phone:d.phone,city:d.city,state:d.state,zip:d.zip,
    service_types:d.service_types,vehicle_tier:["commercial","light_duty","both"].includes(d.vehicle_tier)?d.vehicle_tier:"commercial",coverage_radius_miles:d.coverage_radius_miles,can_tow_attached_trailer:d.can_tow_attached_trailer,
    locked_rate_card:locked,coi_expiry:d.coi_expiry,w9_path:d.w9_path,coi_path:d.coi_path,
    auto_liability_1m:d.auto_liability_1m,general_liability_1m:d.general_liability_1m,onhook_cargo_100k:d.onhook_cargo==="yes",
    sms_consent:!!d.sms_consent,identity_confirmed:true,identity_note:b.note||"Confirmed by HQ call",status:"approved",lat:d.lat??undefined,lng:d.lng??undefined}).eq("id",sub.vendor_id);
  if(error) return json({error:error.message},500);
  await s.from("vendor_submissions").update({status:"approved",identity_confirmed:true,identity_note:b.note||null}).eq("id",sub.id);
  return json({ok:true});
}}}})
