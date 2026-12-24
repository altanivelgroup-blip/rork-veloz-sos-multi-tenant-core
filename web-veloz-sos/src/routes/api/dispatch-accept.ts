import { createFileRoute } from "@tanstack/react-router";
import { json, serviceClient } from "@/server/db";
export const Route = createFileRoute("/api/dispatch-accept")({ server:{ handlers:{ POST: async({request})=>{
  const b:any=await request.json().catch(()=>({})); const s=serviceClient();
  const eta=new Date(Date.now()+Number(b.etaMinutes||30)*60000).toISOString();
  const {data,error}=await s.rpc("accept_dispatch",{p_token:String(b.token||""),p_eta:eta});
  if(error) return json({error:error.message},409);
  // VelozOS messaging: open the incident thread, notify the vendors who lost out.
  try{
    const incidentId=String(data);
    const {data:inc}=await s.from("incidents").select("assigned_vendor_id").eq("id",incidentId).maybeSingle();
    const {data:ds}=await s.from("dispatches").select("*,vendors(company_name)").eq("incident_id",incidentId);
    const winner=(ds||[]).find((d:any)=>d.accepted_at);
    if(winner){
      await s.from("velozos_messages").insert({incident_id:incidentId,dispatch_id:winner.id,vendor_id:winner.vendor_id,kind:"system",sender_label:"VelozOS",body:`${winner.vendors?.company_name||"A vendor"} accepted this job. ETA set — the incident chat thread is now open to the driver, vendor, dispatcher and Command Center.`,payload:{eta_at:eta}});
      const losers=(ds||[]).filter((d:any)=>!d.accepted_at&&d.status==="filled");
      for(const l of losers){
        await s.from("velozos_messages").insert({incident_id:incidentId,dispatch_id:l.id,vendor_id:l.vendor_id,kind:"filled_notice",recipient_label:l.vendors?.company_name||null,body:"This job is filled — another vendor accepted first. Thank you.",payload:{}});
      }
      await s.from("incident_logs").insert({incident_id:incidentId,actor:"System",message:"Incident chat thread opened; other offered vendors notified inside VelozOS messaging that the job is filled."});
    }
  }catch{}
  return json({ok:true,incidentId:data});
}}}})
