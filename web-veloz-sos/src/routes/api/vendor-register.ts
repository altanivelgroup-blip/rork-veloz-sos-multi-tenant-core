import { createFileRoute } from "@tanstack/react-router";
import { capRateCard, json, serviceClient } from "@/server/db";
const MAX=10*1024*1024;
function okFile(f:any){ return f && f.size<=MAX && (f.type.startsWith("image/")||f.type==="application/pdf"); }
export const Route = createFileRoute("/api/vendor-register")({ server:{ handlers:{ POST: async({request})=>{
  const form=await request.formData().catch(()=>null); if(!form) return json({error:"Expected a form upload"},400);
  const get=(k:string)=>String(form.get(k)||"");
  const data:any={ company_name:get("company_name"), phone:get("phone"), city:get("city"), state:get("state"), zip:get("zip"),
    vehicle_tier:get("vehicle_tier"), service_types:get("service_types").split(",").filter(Boolean), coverage_radius_miles:Number(get("coverage_radius_miles")||50),
    can_tow_attached_trailer:get("can_tow_attached_trailer")==="true", dispatch_phone_confirm:get("dispatch_phone_confirm")==="true",
    coi_expiry:get("coi_expiry"), auto_liability_1m:get("auto_liability_1m")==="true", general_liability_1m:get("general_liability_1m")==="true",
    onhook_cargo:get("onhook_cargo"), sms_consent:get("sms_consent")==="true",
    signature_name:get("signature_name"), signature_title:get("signature_title"), signature_at:get("signature_at"),
    agreement_text:get("agreement_text"), lat:get("lat")?Number(get("lat")):null, lng:get("lng")?Number(get("lng")):null };
  try{ data.locked_rate_card=capRateCard(JSON.parse(get("locked_rate_card")||"{}")); }catch{ return json({error:"Invalid rate card"},400); }
  if(!data.company_name||!data.phone) return json({error:"Company name and phone are required"},400);
  if(!["commercial","light_duty","both"].includes(data.vehicle_tier)) return json({error:"Vehicle tier is required (commercial, light-duty, or both)"},400);
  if(!data.service_types.length) return json({error:"Choose at least one service"},400);
  if(!data.dispatch_phone_confirm) return json({error:"Confirm the 24/7 dispatch phone"},400);
  if(!data.coi_expiry||new Date(data.coi_expiry)<=new Date()) return json({error:"Insurance expiry must be in the future"},400);
  if(!data.auto_liability_1m||!data.general_liability_1m) return json({error:"Both $1M insurance boxes are required"},400);
  const needsCargo=data.service_types.some((t:string)=>t.includes("towing")||t.includes("winch"));
  if(needsCargo&&data.onhook_cargo!=="yes") return json({error:"$100K+ on-hook/cargo is required for towing and winch shops"},400);
  const w9=form.get("w9") as any, coi=form.get("coi") as any;
  if(!okFile(w9)||!okFile(coi)) return json({error:"W-9 and insurance certificate are required (PDF or photo, up to 10 MB each)"},400);
  const s=serviceClient();
  const vesnIn=get("vendor_id").trim();
  let vendor:any=null;
  if(vesnIn){ const {data:v}=await s.from("vendors").select("*").eq("vesn_id",vesnIn).maybeSingle(); vendor=v||null;
    if(vendor&&["approved","suspended"].includes(vendor.status)) return json({error:"This shop is already registered. Contact HQ."},409);
    if(vendor){ const {count}=await s.from("vendor_submissions").select("*",{count:"exact",head:true}).eq("vendor_id",vendor.id).eq("status","pending_review"); if((count||0)>0&&!get("private_token")) return json({error:"A submission is already pending for this shop."},409); }
  }
  const privateToken=get("private_token");
  let identityConfirmed=false;
  if(privateToken){const {data:prev}=await s.from("vendor_submissions").select("*").eq("private_token",privateToken).maybeSingle();if(!prev||!vendor||prev.vendor_id!==vendor.id)return json({error:"Invalid private registration link"},403);identityConfirmed=true;}
  const stamp=Date.now();
  async function upload(f:any,prefix:string){ const path=`${prefix}-${stamp}-${f.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`; const buf=Buffer.from(await f.arrayBuffer()); const {error}=await s.storage.from("vendor-docs").upload(path,buf,{contentType:f.type,upsert:false}); if(error) throw new Error(error.message); return path; }
  let w9Path:string,coiPath:string; try{ w9Path=await upload(w9,"w9"); coiPath=await upload(coi,"coi"); }catch(e:any){ return json({error:e.message},500); }
  data.w9_path=w9Path; data.coi_path=coiPath;
  const vesn = vendor?.vesn_id || ("VESN-"+Math.random().toString(36).slice(2,6).toUpperCase());

  if(!vendor){
    const {data:v,error}=await s.from("vendors").insert({vesn_id:vesn,company_name:data.company_name,phone:data.phone,city:data.city,state:data.state,zip:data.zip,status:"pending_review",vehicle_tier:data.vehicle_tier,lat:data.lat,lng:data.lng}).select("*").single();
    if(error) return json({error:error.message},500); vendor=v;
  } else {
    await s.from("vendors").update({status:"pending_review"}).eq("id",vendor.id);
  }
  const {data:sub,error}=await s.from("vendor_submissions").insert({vendor_id:vendor.id,vesn_id:vesn,data,status:"pending_review",identity_confirmed:identityConfirmed}).select("*").single();
  if(error) return json({error:error.message},500);
  return json({ok:true, vesn_id:vesn, submission_id:sub.id, identity_confirmed:identityConfirmed});
}}}})
