import { createFileRoute } from "@tanstack/react-router";
import { json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/estimate")({ server:{ handlers:{ POST: async({request})=>{
  const form=await request.formData().catch(()=>null); if(!form) return json({error:"Expected form"},400);
  const token=String(form.get("token")||""); const amount=Number(form.get("amount")||0); const desc=String(form.get("description")||"");
  if(!(amount>=0)||!desc) return json({error:"Description and a valid amount are required"},400);
  const s=serviceClient();
  const {data:d}=await s.from("dispatches").select("*").eq("token",token).maybeSingle();
  if(!d||d.status!=="accepted") return json({error:"This link cannot submit estimates"},403);
  const {data:ests}=await s.from("estimates").select("amount,approval_status").eq("incident_id",d.incident_id);
  const total=(ests||[]).filter((e:any)=>e.approval_status!=="declined").reduce((a:any,e:any)=>a+Number(e.amount),0)+amount;
  const photo=form.get("photo") as any;
  let photoPath:string|null=null;
  if(total>500){
    if(!photo||!photo.size) return json({error:"Estimates over $500 need a part photo"},400);
    const path=`inc-${d.incident_id}-${Date.now()}-${photo.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
    const {error}=await s.storage.from("part-photos").upload(path,Buffer.from(await photo.arrayBuffer()),{contentType:photo.type});
    if(error) return json({error:error.message},500); photoPath=path;
  }
  const {data:est,error}=await s.from("estimates").insert({incident_id:d.incident_id,vendor_id:d.vendor_id,description:desc,amount,part_photo_path:photoPath,approval_status:total>500?"awaiting_dispatcher":"not_required",created_by:"Vendor"}).select("*").single();
  if(error) return json({error:error.message},500);
  await s.from("incident_logs").insert({incident_id:d.incident_id,actor:"Vendor",message:`Estimate submitted: $${amount} — ${total>500?"awaiting dispatcher approval":"within $500 limit"}`});
  return json({estimate:est,total});
}}}})
