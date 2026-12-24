import { createFileRoute } from "@tanstack/react-router";
import { json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/dispatch-link")({ server:{ handlers:{ GET: async({request})=>{
  const token=new URL(request.url).searchParams.get("token"); const s=serviceClient();
  const {data:d}=await s.from("dispatches").select("*,vendors(company_name,phone,locked_rate_card)").eq("token",String(token||"")).maybeSingle();
  if(!d) return json({error:"Link not found"},404);
  const {data:inc}=await s.from("incidents").select("*").eq("id",d.incident_id).maybeSingle();
  if(!inc) return json({error:"Incident not found"},404);
  const {data:ests}=await s.from("estimates").select("*").eq("incident_id",inc.id).order("created_at");
  const filled = inc.status!=="sos_received" && d.status!=="accepted";
  return json({dispatch:d, incident:{id:inc.id,status:inc.status,highway:inc.highway,milepost:inc.milepost,issue_type:inc.issue_type,has_trailer:inc.has_trailer,eta_at:inc.eta_at,assigned_vendor_id:inc.assigned_vendor_id}, vendor:d.vendors, estimates:ests||[], filled, expired: new Date(d.expires_at)<new Date() && d.status!=="accepted"});
}}}})
