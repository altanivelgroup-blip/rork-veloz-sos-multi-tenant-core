import { createFileRoute } from "@tanstack/react-router";
import { json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/vendor-submission")({ server:{ handlers:{ GET: async({request})=>{
  const code=new URL(request.url).searchParams.get("code"); const s=serviceClient();
  const {data:sub}=await s.from("vendor_submissions").select("*").eq("private_token",String(code||"")).maybeSingle();
  if(!sub) return json({error:"Link not found"},404);
  return json({submission:{id:sub.id,vesn_id:sub.vesn_id,data:sub.data,status:sub.status,hq_note:sub.hq_note}});
}}}})
