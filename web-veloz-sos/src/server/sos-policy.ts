import type {Row,Spec} from "../lib/sos-query";
import {driverRoles,operatorRoles} from "./sos-schema";
export type Lookup=(table:string,id:string)=>Promise<Row|null>;
export type Actor={uid:string;profile:Row|null;tenantIds:Set<string>;aidTenantIds:Set<string>};
export const ownerMatches=(uid:string,configured:string|undefined)=>!!configured?.trim()&&uid===configured.trim();
export const isHQ=(a:Actor)=>a.profile?.role==="super_admin";
export const seesTenant=(a:Actor,id:unknown)=>isHQ(a)||(typeof id==="string"&&a.tenantIds.has(id));
export const ownsIncident=(a:Actor,r:Row)=>r.driver_id===a.uid;
export const seesIncident=(a:Actor,r:Row)=>(op(a)&&seesTenant(a,r.tenant_id))||ownsIncident(a,r)||!!(a.profile?.vendor_id&&r.assigned_vendor_id===a.profile.vendor_id);
const op=(a:Actor)=>!!a.profile&&operatorRoles.includes(a.profile.role);
const driver=(a:Actor)=>!!a.profile&&driverRoles.includes(a.profile.role);
export async function canRead(a:Actor,t:string,r:Row,get:Lookup):Promise<boolean>{
 if(t==="profiles")return r.id===a.uid||op(a)&&seesTenant(a,r.tenant_id);
 if(!a.profile)return false;
 if(t==="tenants")return seesTenant(a,r.id);
 if(t==="incidents")return seesIncident(a,r);
 if(t==="vendors")return isHQ(a)||r.status==="approved"||r.id===a.profile.vendor_id;
 if(t==="vendor_submissions")return isHQ(a);
 if(t==="patrol_units")return seesTenant(a,r.tenant_id)||a.aidTenantIds.has(r.tenant_id);
 if(t==="rotation_entries")return seesTenant(a,r.tenant_id);
 if(t==="county_payments")return isHQ(a)||r.state_tenant_id===a.profile.tenant_id||r.county_tenant_id===a.profile.tenant_id;
 if(t==="mutual_aid_events")return isHQ(a)||r.state_tenant_id===a.profile.tenant_id||(r.county_tenant_ids||[]).includes(a.profile.tenant_id);
 if(["incident_logs","estimates","vendor_payments"].includes(t)){const i=await get("incidents",r.incident_id);return !!i&&seesIncident(a,i)&&(t!=="vendor_payments"||op(a));}
 return false;
}
export const allowedFields=(row:Row,fields:string[])=>Object.keys(row).every(k=>fields.includes(k));
const driverInsert=["client_id","tenant_id","driver_id","driver_name","driver_phone","driver_tier","dispatch_fee_amount","has_trailer","lat","lng","accuracy_m","heading_deg","speed_mps","captured_at","gps_verified","highway","milepost","status","issue_type"];
const vendorInsert=["vesn_id","company_name","phone","city","state","zip","service_types","vehicle_tier","lat","lng","coverage_radius_miles","can_tow_attached_trailer","status"];
const tenantInsert=["name","tenant_type","state_code","status","label"];
const tenantBilling=["billing_type","flat_monthly","base_monthly","setup_fee","payment_terms_days","po_number","per_county_fee_veloz"];
export async function allowWrite(a:Actor,s:Spec,patch:Row,old:Row|null,get:Lookup){
 if(!a.profile||s.op==="delete")return false;
 const insert=!old&&(s.op==="insert"||s.op==="upsert");
 const edit=!!old&&(s.op==="update"||s.op==="upsert");
 switch(s.table){
 case "tenants":return insert?isHQ(a)&&allowedFields(patch,tenantInsert)&&["state_master","commercial"].includes(patch.tenant_type)&&patch.status==="invited":
  edit&&((isHQ(a))||(a.profile.role==="state_admin"&&old.id===a.profile.tenant_id))&&allowedFields(patch,isHQ(a)?tenantBilling:tenantBilling.filter(x=>x!=="per_county_fee_veloz"));
 case "vendors":return insert&&op(a)&&allowedFields(patch,vendorInsert)&&patch.status==="imported";
 case "patrol_units":return insert&&op(a)&&seesTenant(a,patch.tenant_id)&&allowedFields(patch,["tenant_id","name","area_label","status","lat","lng"]);
 case "incidents":
  if(insert)return (driver(a)||op(a))&&allowedFields(patch,driverInsert)&&patch.driver_id===a.uid&&patch.tenant_id===a.profile.tenant_id&&patch.status==="sos_received";
  if(edit){
   if((driver(a)||op(a))&&ownsIncident(a,old)&&old.status==="sos_received")return allowedFields(patch,["issue_type","has_trailer"]);
   if(op(a)&&seesTenant(a,old.tenant_id))return allowedFields(patch,["status"]);
  }return false;
 case "vendor_payments":{let i=await get("incidents",patch.incident_id);return insert&&op(a)&&!!i&&seesTenant(a,i.tenant_id)&&patch.vendor_id===i.assigned_vendor_id&&allowedFields(patch,["incident_id","vendor_id","method","amount","reference"]);}
 case "county_payments":{const county=await get("tenants",patch.county_tenant_id);return insert&&op(a)&&!!county&&county.parent_tenant_id===patch.state_tenant_id&&(isHQ(a)||a.profile.role==="state_admin"&&a.profile.tenant_id===patch.state_tenant_id)&&allowedFields(patch,["county_tenant_id","state_tenant_id","for_month","amount","reference"]);}
 case "mutual_aid_events":
  if(insert){if(!(isHQ(a)||a.profile.role==="state_admin"&&patch.state_tenant_id===a.profile.tenant_id)||!allowedFields(patch,["state_tenant_id","county_tenant_ids","reason","ends_at","created_by"])||!Array.isArray(patch.county_tenant_ids))return false;for(const id of patch.county_tenant_ids){const t=await get("tenants",id);if(t?.parent_tenant_id!==patch.state_tenant_id)return false;}return true;}
  return edit&&(isHQ(a)||a.profile.role==="state_admin"&&old.state_tenant_id===a.profile.tenant_id)&&allowedFields(patch,["active"]);
 default:return false;
 }
}
export function publicRow(a:Actor,t:string,row:Row):Row {
 const out={...row};
 if(t==="vendors"&&!isHQ(a)&&row.id!==a.profile?.vendor_id){for(const k of ["w9_path","coi_path","identity_note","identity_confirmed","sms_consent","sms_opt_out"])delete out[k];}
 if(t==="tenants"&&!isHQ(a)){delete out.stripe_customer_id;delete out.default_payment_method;}
 return out;
}
