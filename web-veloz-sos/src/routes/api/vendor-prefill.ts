import { createFileRoute } from "@tanstack/react-router";
import { json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/vendor-prefill")({ server:{ handlers:{ GET: async({request})=>{
  const id=new URL(request.url).searchParams.get("vendor_id"); if(!id) return json({error:"vendor_id required"},400);
  const s=serviceClient(); const {data}=await s.from("vendors").select("id,vesn_id,company_name,phone,city,state,zip,status").eq("vesn_id",id).maybeSingle();
  if(!data) return json({found:false});
  return json({found:true, vendor:{company_name:data.company_name,phone:data.phone,city:data.city,state:data.state,zip:data.zip}, status:data.status});
}}}})
