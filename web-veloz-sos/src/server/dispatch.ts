import { isTwilioConnected } from "./db";
function miles(a:any,bStatic:any,c:any,d:any){ const R=3958.8,rad=Math.PI/180; const p1=a*rad,p2=c*rad,dp=(c-a)*rad,dl=(d-bStatic)*rad; const h=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }

// Closest-first vendor matching (approved within coverage first; imported <=100mi fallback).
// Writes dispatches rows + VelozOS native messages for each offered vendor.
export async function runDispatch(s:any, inc:any, roundIn?:number){
  if(inc.status!=="sos_received")return {error:"Incident already dispatched",status:409};
  if(!inc.issue_type) return {error:"Pick what help the driver needs first, or alert the dispatcher.", status:400};
  if(inc.lat==null) return {error:"No GPS position — dispatcher alerted to call the driver.", status:400};
  const {data:tenant}=await s.from("tenants").select("*").eq("id",inc.tenant_id).maybeSingle();
  const {data:vendors}=await s.from("vendors").select("*").eq("status","approved");
  const round=Number(roundIn||1);
  const pool = inc.driver_tier==="consumer"?["light_duty","both"]:["commercial","both"];
  const eligible=(v:any)=> v.service_types?.includes(inc.issue_type) && pool.includes(v.vehicle_tier||"commercial") && v.lat!=null && v.coi_expiry && new Date(v.coi_expiry)>new Date();
  const withDist=(list:any[])=>list.filter(eligible).map((v:any)=>({...v,_dist:miles(inc.lat,inc.lng,v.lat,v.lng)})).filter((v:any)=>v._dist<=Number(v.coverage_radius_miles||50)).sort((a:any,c:any)=>a._dist-c._dist);
  let chosen:any[]=[]; let note="";
  if(tenant?.tenant_type==="county_sub"){
    const {data:rot}=await s.from("rotation_entries").select("*,vendors(*)").eq("tenant_id",inc.tenant_id).order("position");
    const rotVendors=(rot||[]).map((r:any)=>r.vendors).filter(Boolean);
    chosen=withDist(rotVendors);
    if(!chosen.length&&tenant.vesn_overflow_enabled){ chosen=withDist(vendors||[]).slice(0,3); note="No local rotation match — VESN overflow used."; }
    if(!chosen.length&&!tenant.vesn_overflow_enabled) note="No local match and VESN overflow is off — dispatcher alerted.";
  } else {
    chosen=withDist(vendors||[]).slice(0,3);
    if(!chosen.length){
      const {data:imported}=await s.from("vendors").select("*").eq("status","imported");
      const imp=(imported||[]).filter(eligible).map((v:any)=>({...v,_dist:miles(inc.lat,inc.lng,v.lat,v.lng)})).filter((v:any)=>v._dist<=100&&(v.sms_consent)).sort((a:any,c:any)=>a._dist-c._dist).slice(0,3);
      const callOnly=(imported||[]).filter(eligible).map((v:any)=>({...v,_dist:miles(inc.lat,inc.lng,v.lat,v.lng)})).filter((v:any)=>v._dist<=100&&!v.sms_consent);
      if(imp.length){ chosen=imp; note="Imported fallback used (no approved partner within 100 miles)."; }
      else if(callOnly.length){ return {matches:callOnly.map((v:any)=>({vendor:v,dist:Math.round(v._dist*10)/10,callOnly:true})), texting:false, note:"Imported vendors found — no recorded text consent, so call them."}; }
    }
  }
  const out:any[]=[];
  const twilio=isTwilioConnected();
  for(const v of chosen.slice(0,3)){
    const {data:d,error}=await s.from("dispatches").insert({incident_id:inc.id,vendor_id:v.id,round}).select("*").single();
    if(!error&&d){
      out.push({vendor:v,dist:Math.round(v._dist*10)/10,token:d.token,callOnly:false});
      const imported=v.status==="imported";
      await s.from("velozos_messages").insert({
        incident_id:inc.id, dispatch_id:d.id, vendor_id:v.id, kind:"dispatch_offer",
        channel: imported?"sms_fallback":"in_app",
        sms_status: imported?(twilio?"pending_provider":"not_connected"):"not_attempted",
        recipient_label:v.company_name,
        body:`New Veloz SOS job: ${inc.issue_type} · ${inc.highway||"Highway on file"} ${inc.milepost||""} · ${Math.round(v._dist*10)/10} mi away${inc.has_trailer?" · attached trailer":""}. Tap to accept with your arrival time.`,
        payload:{ highway_corridor:[inc.highway,inc.milepost].filter(Boolean).join(" ")||null, distance_miles:Math.round(v._dist*10)/10, issue_type:inc.issue_type, has_trailer:!!inc.has_trailer, locked_rate_card:v.locked_rate_card||null, accept_url:`/dispatch/accept/${d.token}` }
      });
    }
  }
  await s.from("incident_logs").insert({incident_id:inc.id,actor:"System",message:`Dispatch round ${round} (${inc.driver_tier==="consumer"?"light-duty passenger network":"commercial Class 3–8 network"}): offered to ${out.length} vendor(s) via VelozOS messaging${twilio?"":" (SMS not connected — vendors reached in-app or by call)"}`});
  return {matches:out, texting:twilio, note};
}
