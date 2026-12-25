import {randomBytes,randomUUID,createHash} from "node:crypto";
import {ISSUES,PASSENGER_SERVICES} from "../lib/veloz-utils";
import type {Row,Spec} from "../lib/sos-query";
export const TABLES = ["tenants","profiles","invites","vendors","vendor_submissions","patrol_units","incidents","incident_logs","dispatches","estimates","vendor_payments","rotation_entries","county_payments","mutual_aid_events","mutual_aid_requests","velozos_messages"] as const;
export const namespace = ["veloz_sos","core"] as const;
export const roles = ["super_admin","state_admin","county_admin","dispatcher","driver","vendor","commercial_driver","consumer_driver"];
export const driverRoles = ["driver","commercial_driver","consumer_driver"];
export const operatorRoles = ["super_admin","state_admin","county_admin","dispatcher"];
const defaults:Record<string,Row> = {
 tenants:{status:"invited",label:null,parent_tenant_id:null,corridor_bounds:null,monthly_sub_rate:0,vesn_overflow_enabled:true,state_code:null,billing_type:null,flat_monthly:null,base_monthly:null,per_county_fee_veloz:null,setup_fee:0,setup_fee_invoiced:false,payment_terms_days:30,po_number:null,stripe_customer_id:null,default_payment_method:null,card_brand:null,card_last4:null},
 profiles:{email:null,display_name:null,full_name:null,phone:null,tenant_id:null,vendor_id:null,patrol_unit_id:null,email_verified:false,truck_class:null,vehicle_type:null,has_trailer_default:false},
 vendors:{vesn_id:null,phone:null,city:null,state:null,zip:null,service_types:[],coverage_radius_miles:50,can_tow_attached_trailer:false,status:"pending_review",vehicle_tier:"commercial",locked_rate_card:null,coi_expiry:null,w9_path:null,coi_path:null,auto_liability_1m:false,general_liability_1m:false,onhook_cargo_100k:null,sms_consent:false,sms_opt_out:false,identity_confirmed:false,identity_note:null,lat:null,lng:null},
 vendor_submissions:{status:"pending_review",identity_confirmed:false,identity_note:null,hq_note:null},
 patrol_units:{status:"off_duty",area_label:null,driver_id:null,lat:null,lng:null},
 incidents:{client_id:null,driver_id:null,driver_name:null,driver_phone:null,lat:null,lng:null,accuracy_m:null,heading_deg:null,speed_mps:null,captured_at:null,highway:null,milepost:null,gps_verified:false,issue_type:null,has_trailer:null,status:"sos_received",assigned_vendor_id:null,assigned_patrol_id:null,eta_at:null,dispatch_fee_status:"not_due",stripe_payment_intent_id:null,cleared_at:null,driver_tier:null,dispatch_fee_amount:null,phone_verified:false},
 dispatches:{round:1,accepted_at:null,status:"offered"},
 estimates:{vendor_id:null,part_photo_path:null,approval_status:"not_required",approved_by:null,approved_at:null,created_by:null},
 vendor_payments:{vendor_id:null,reference:null,paid_at:null,recorded_by:"Recorded by the carrier"},
 county_payments:{reference:null,recorded_by:null,label:"Recorded by the state"},
 mutual_aid_events:{active:true,created_by:null},mutual_aid_requests:{status:"pending",incident_id:null,decided_at:null},
 velozos_messages:{dispatch_id:null,vendor_id:null,kind:"chat",channel:"in_app",sms_status:"not_attempted",recipient_label:null,sender_profile_id:null,sender_label:null,body:null,payload:{}},
 invites:{vendor_id:null,accepted_at:null,created_by:null},incident_logs:{actor:null},rotation_entries:{}
};
export const tableAllowed=(t:string)=> (TABLES as readonly string[]).includes(t);
export function clean(row:Row):Row {return JSON.parse(JSON.stringify(row));}
export function deterministicId(s:string){return createHash("sha256").update(s).digest("hex");}
export function makeRow(table:string,input:Row,now=new Date()):Row {
 const stamp=now.toISOString();
 const data=clean(input);
 let id=data.id||randomUUID();
 if(table==="incidents"&&data.client_id) id=deterministicId("incident:"+data.client_id);
 if(table==="dispatches")id=deterministicId("dispatch:"+data.incident_id+":"+data.vendor_id+":"+(data.round||1));
 if(table==="rotation_entries")id=deterministicId("rotation:"+data.tenant_id+":"+data.vendor_id);
 if(table==="profiles"&&!data.id)throw Error("Firebase UID required");
 if(typeof id!=="string"||!id||id.includes("/"))throw Error("Invalid record ID");
 const row:Row={...defaults[table],created_at:stamp,...data,id};
 if(table==="invites"||table==="dispatches"){row.token=randomBytes(24).toString("hex");row.expires_at=new Date(+now+(table==="invites"?7*864e5:30*60e3)).toISOString();}
 if(table==="vendor_submissions")row.private_token=randomBytes(24).toString("hex");
 if(["vendors","vendor_submissions"].includes(table))row.updated_at=stamp;
 if(table==="county_payments")row.received_date ||= stamp.slice(0,10);
 if(table==="mutual_aid_events")row.starts_at ||= stamp;
 validateRow(table,row);
 return row;
}
const enums:Record<string,Record<string,string[]>>={
 tenants:{tenant_type:["state_master","county_sub","commercial"],status:["invited","active","suspended"],billing_type:["flat_statewide","base_plus_county"]},
 profiles:{role:roles,truck_class:["class3_5_dually_hotshot","box_truck","class7_8_semi"],vehicle_type:["car","suv","light_pickup"]},
 incidents:{status:["sos_received","vendor_dispatched","en_route","on_scene","cleared"],driver_tier:["commercial","consumer","gov_patrol"],dispatch_fee_status:["not_due","processing","paid","failed","refunded","not_charged"]},
 vendors:{status:["imported","pending_review","approved","suspended"],vehicle_tier:["commercial","light_duty","both"]},
 vendor_submissions:{status:["pending_review","approved","changes_requested","rejected"]},
 patrol_units:{status:["on_duty_available","on_duty_assigned","off_duty"]},
 dispatches:{status:["offered","accepted","filled","expired","manual"]},
 estimates:{approval_status:["not_required","awaiting_dispatcher","approved","declined"]},
};
const required:Record<string,string[]>={tenants:["name","tenant_type"],profiles:["id","role"],invites:["email","role","tenant_id"],vendors:["company_name"],vendor_submissions:["data"],patrol_units:["tenant_id","name"],incidents:["tenant_id"],incident_logs:["incident_id","message"],dispatches:["incident_id","vendor_id"],estimates:["incident_id","description","amount"],vendor_payments:["incident_id","method","amount"],rotation_entries:["tenant_id","vendor_id","position"],county_payments:["county_tenant_id","state_tenant_id","for_month","amount"],mutual_aid_events:["state_tenant_id","county_tenant_ids","reason","ends_at"],mutual_aid_requests:["event_id","from_tenant_id","to_tenant_id","patrol_unit_id"],velozos_messages:["incident_id"]};
export function validateRow(table:string,row:Row){
 if(!tableAllowed(table))throw Error("Unknown collection");
 for(const k of required[table]||[])if(row[k]===null||row[k]===undefined||row[k]==="")throw Error(k+" is required");
 for(const [k,allowed] of Object.entries(enums[table]||{}))if(row[k]!=null&&!allowed.includes(row[k]))throw Error("Invalid "+k);
 if(table==="incidents"){
  if(row.client_id!==null&&!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(row.client_id))throw Error("Invalid SOS ID");
  if(row.issue_type&&!([...ISSUES,...PASSENGER_SERVICES].some(x=>x.id===row.issue_type)))throw Error("Invalid service");
  if(row.lat!=null&&(!Number.isFinite(row.lat)||Math.abs(row.lat)>90)||row.lng!=null&&(!Number.isFinite(row.lng)||Math.abs(row.lng)>180))throw Error("Invalid GPS position");
 }
 if(["estimates","vendor_payments","county_payments"].includes(table)&&(!Number.isFinite(row.amount)||row.amount<0))throw Error("Invalid amount");
 if(table==="mutual_aid_events"&&(!Array.isArray(row.county_tenant_ids)||new Set(row.county_tenant_ids).size<2))throw Error("Choose at least two counties");
 if(table==="vendors"&&Number(row.locked_rate_card?.after_hours_pct||0)>35)throw Error("After-hours rate cannot exceed 35%");
}
export function updateRow(table:string,old:Row,patch:Row,now=new Date()):Row {
 const out:Row={...old,...clean(patch),id:old.id,created_at:old.created_at};
 if(table==="incidents"){
  const flow=enums.incidents.status;
  if(flow.indexOf(out.status)<flow.indexOf(old.status))throw Error("Incident status can only move forward");
  if(out.status==="cleared"&&!out.cleared_at)out.cleared_at=now.toISOString();
 }
 if(["vendors","vendor_submissions"].includes(table))out.updated_at=now.toISOString();
 validateRow(table,out);return out;
}
export function matches(row:Row,spec:Spec){return spec.filters.every(f=>f.op==="eq"?row[f.key]===f.value:row[f.key]!==f.value);}
