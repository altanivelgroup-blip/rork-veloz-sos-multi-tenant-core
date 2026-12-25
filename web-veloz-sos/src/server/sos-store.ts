import type {Firestore,Transaction} from "firebase-admin/firestore";
import {sosFirestore,sosStorage} from "./firebase-admin";
import {Query,errorResult,finish,type Row,type Spec,type Result} from "../lib/sos-query";
import {clean,makeRow,updateRow,matches,tableAllowed,namespace,deterministicId,driverRoles} from "./sos-schema";
import {canRead,allowWrite,publicRow,isHQ,ownsIncident,ownerMatches,type Actor} from "./sos-policy";

const safeId=(id:unknown):id is string=>typeof id==="string"&&id.length>0&&id.length<=256&&!id.includes("/");
export const rootRef=(db=sosFirestore())=>db.collection(namespace[0]).doc(namespace[1]);
const collection=(db:Firestore,t:string)=>{if(!tableAllowed(t))throw Error("Unknown collection");return rootRef(db).collection(t);};
export async function getRecord(db:Firestore,t:string,id:unknown,tx?:Transaction):Promise<Row|null>{
 if(!safeId(id))return null;
 const ref=collection(db,t).doc(id);
 const snap=tx?await tx.get(ref):await ref.get();
 return snap.exists?{...snap.data(),id:snap.id}:null;
}
async function readRows(db:Firestore,s:Spec,tx?:Transaction):Promise<Row[]> {
 const col=collection(db,s.table);
 const id=s.filters.find(f=>f.op==="eq"&&f.key==="id");
 if(id){const r=await getRecord(db,s.table,id.value,tx);return r&&matches(r,s)?[r]:[];}
 const eq=s.filters.find(f=>f.op==="eq");
 const q=eq?col.where(eq.key,"==",eq.value):col;
 const snap=tx?await tx.get(q):await q.get();
 return snap.docs.map(d=>({...d.data(),id:d.id})).filter(r=>matches(r,s));
}
const allSpec=(table:string,filters:Spec["filters"]=[]):Spec=>({table,op:"select",fields:"*",filters});
export async function actorOf(db:Firestore,uid:string,tx?:Transaction):Promise<Actor>{
 const profile=await getRecord(db,"profiles",uid,tx);
 const tenantIds=new Set<string>(),aidTenantIds=new Set<string>();
 if(profile?.tenant_id){
  const own=await getRecord(db,"tenants",profile.tenant_id,tx);
  if(own?.status==="suspended")return {uid,profile:null,tenantIds,aidTenantIds};
  if(own)tenantIds.add(own.id);
  if(profile.role==="state_admin"){
   const children=await readRows(db,allSpec("tenants",[{key:"parent_tenant_id",op:"eq",value:profile.tenant_id}]),tx);
   children.filter(t=>t.status!=="suspended").forEach(t=>tenantIds.add(t.id));
  }
  if(profile.role==="county_admin"){
   const events=await readRows(db,allSpec("mutual_aid_events"),tx);
   for(const e of events)if(e.active&&new Date(e.ends_at)>new Date()&&e.county_tenant_ids?.includes(profile.tenant_id))for(const tid of e.county_tenant_ids)aidTenantIds.add(tid);
  }
 }
 return {uid,profile,tenantIds,aidTenantIds};
}
function fieldParts(fields:string){
 let depth=0,start=0;const parts:string[]=[];
 for(let i=0;i<fields.length;i++){if(fields[i]==="(")depth++;else if(fields[i]===")")depth--;else if(fields[i]===","&&depth===0){parts.push(fields.slice(start,i).trim());start=i+1;}}
 parts.push(fields.slice(start).trim());return parts;
}
export async function project(db:Firestore,t:string,r:Row,fields:string,a?:Actor):Promise<Row>{
 const row=a?publicRow(a,t,r):r;
 if(fields==="*")return row;
 const result:Row={};
 for(const part of fieldParts(fields)){
  if(part==="*"){Object.assign(result,row);continue;}
  const m=/^(tenants|vendors|incidents)(?:![a-z_]+)?\(([^()]+)\)$/.exec(part);
  if(m){
   const jt=m[1],jid=jt==="tenants"?r.tenant_id:jt==="vendors"?(r.assigned_vendor_id||r.vendor_id):r.incident_id;
   const joined=await getRecord(db,jt,jid);
   result[jt]=joined&&(!a||await canRead(a,jt,joined,(table,id)=>getRecord(db,table,id)))?await project(db,jt,joined,m[2],a):null;
  } else if(/^[a-z_]+$/.test(part)&&Object.hasOwn(row,part))result[part]=row[part];
 }
 return result;
}
function validateSpec(s:Spec,client:boolean){
 if(!s||!tableAllowed(s.table)||!["select","insert","update","upsert","delete"].includes(s.op)||typeof s.fields!=="string"||s.fields.length>300||!Array.isArray(s.filters)||s.filters.length>8)throw Error("Invalid data request");
 for(const f of s.filters)if(!f||!/^[a-z_]+$/.test(f.key)||!["eq","neq"].includes(f.op)||!["string","number","boolean"].includes(typeof f.value)&&f.value!==null)throw Error("Invalid filter");
 if(s.order&&(!/^[a-z_]+$/.test(s.order.key)||typeof s.order.ascending!=="boolean"))throw Error("Invalid sort");
 if(s.limit!==undefined&&(!Number.isInteger(s.limit)||s.limit<1||s.limit>2000))throw Error("Invalid limit");
 if(s.mode&&!["single","maybeSingle"].includes(s.mode))throw Error("Invalid result mode");
 if(client&&s.op!=="select"&&s.op!=="insert"&&s.op!=="upsert"&&s.op!=="update")throw Error("Not allowed");
 if(["update","delete"].includes(s.op)&&!s.filters.length)throw Error("Refusing unfiltered mutation");
 if(s.op==="upsert"&&s.onConflict&&s.onConflict!=="client_id")throw Error("Unsupported upsert");
}
export async function execute(s:Spec,uid?:string,db=sosFirestore()):Promise<Result>{
 try{
  validateSpec(s,!!uid);
  if(s.op==="select"){
   const a=uid?await actorOf(db,uid):undefined;
   if(a&&!a.profile&&s.table!=="profiles")return errorResult("SOS profile required");
   let rows=await readRows(db,s);
   if(a){const visible:Row[]=[]; const cache=new Map<string,Promise<Row|null>>();const get=(t:string,id:string)=>{const k=t+"/"+id;if(!cache.has(k))cache.set(k,getRecord(db,t,id));return cache.get(k)!;};
    for(const r of rows)if(await canRead(a,s.table,r,get))visible.push(r);rows=visible;
   }
   // Sort and limit full records before applying select projections.
   const result=finish(rows,s);
   if(result.error||result.data==null)return result;
   result.data=Array.isArray(result.data)?await Promise.all(result.data.map(r=>project(db,s.table,r,s.fields,a))):await project(db,s.table,result.data,s.fields,a);
   return result;
  }
  const rows=await db.runTransaction(async tx=>{
   const a=uid?await actorOf(db,uid,tx):undefined;
   const get=(t:string,id:string)=>getRecord(db,t,id,tx);
   const inputs=Array.isArray(s.payload)?s.payload:[s.payload];
   const plans:{id:string;row:Row|null}[]=[];
   if(s.op==="insert"||s.op==="upsert"){
    if(inputs.length>100||!inputs.length||inputs.some(x=>!x||typeof x!=="object"||Array.isArray(x)))throw Error("Invalid records");
    for(const patch of inputs){
     const row=makeRow(s.table,patch);
     const old=await get(s.table,row.id);
     // Idempotent retries of an SOS cannot rewind status or overwrite the caller.
     if(s.table==="incidents"&&old&&s.op==="upsert"&&s.onConflict==="client_id"){
      if(old.client_id!==patch.client_id||old.driver_id!==patch.driver_id||old.tenant_id!==patch.tenant_id||
       a&&(!ownsIncident(a,old)||!([...driverRoles,"super_admin","state_admin","county_admin","dispatcher"].includes(a.profile?.role))))throw Error("SOS ID belongs to another request");
      const row=old.status==="sos_received"&&patch.issue_type&&!old.issue_type?updateRow("incidents",old,{issue_type:patch.issue_type,has_trailer:patch.has_trailer??old.has_trailer}):old;
      plans.push({id:old.id,row});continue;
     }
     if(a&&!await allowWrite(a,s,patch,old,get))throw Error("Not allowed");
     if(a&&s.table==="incidents"){
       const tier=a.profile?.role==="consumer_driver"?"consumer":a.profile?.patrol_unit_id?"gov_patrol":"commercial";
       row.driver_tier=tier;row.dispatch_fee_amount=tier==="consumer"?45:tier==="commercial"?150:null;row.phone_verified=false;
       row.driver_name=a.profile?.display_name||a.profile?.email||null;row.driver_phone=a.profile?.phone||null;
     }
     if(old&&s.op==="insert")throw Error("Record already exists");
     plans.push({id:row.id,row:old?updateRow(s.table,old,patch):row});
    }
   }else{
    const targets=await readRows(db,s,tx);
    if(targets.length>100)throw Error("Too many records");
    for(const old of targets){
     if(a&&!await allowWrite(a,s,s.payload||{},old,get))throw Error("Not allowed");
     if(s.op==="delete"){plans.push({id:old.id,row:null});continue;}
     const row=updateRow(s.table,old,s.payload||{});
     if(s.table==="incidents"&&row.status==="cleared"&&old.status!=="cleared"){
      const estimates=await readRows(db,allSpec("estimates",[{key:"incident_id",op:"eq",value:old.id},{key:"approval_status",op:"eq",value:"awaiting_dispatcher"}]),tx);
      if(estimates.length)throw Error("Cannot clear while a repair estimate awaits dispatcher approval");
     }
     plans.push({id:row.id,row});
    }
   }
   if(s.table==="estimates"&&s.op==="insert"){
    for(const p of plans){if(!p.row)continue;const prev=await readRows(db,allSpec("estimates",[{key:"incident_id",op:"eq",value:p.row.incident_id}]),tx);const total=prev.filter(e=>e.approval_status!=="declined").reduce((n,e)=>n+Number(e.amount),0)+Number(p.row.amount);if(total>500){if(!p.row.part_photo_path)throw Error("A part photo is required for estimates over $500");p.row.approval_status="awaiting_dispatcher";}}
   }
   for(const p of plans){const ref=collection(db,s.table).doc(p.id);if(p.row)tx.set(ref,clean(p.row));else tx.delete(ref);}
   return plans.flatMap(p=>p.row?[p.row]:[]);
  });
  const result=finish(rows,s);
  if(result.error||result.data==null)return result;
  // Mutation fields were validated by policy; avoid returning other private columns.
  result.data=Array.isArray(result.data)?await Promise.all(result.data.map(r=>project(db,s.table,r,s.fields))):await project(db,s.table,result.data,s.fields);
  return result;
 }catch(e:any){console.error("SOS data operation failed",s?.table,s?.op,e?.code||"");return errorResult(e?.message||"Data operation failed");}
}
export async function acceptDispatch(token:string,eta:string,db=sosFirestore()):Promise<Result>{
 try{
  if(!/^[a-f0-9]{48}$/.test(token)||!Number.isFinite(Date.parse(eta)))throw Error("Invalid dispatch link");
  const id=await db.runTransaction(async tx=>{
   const offers=await readRows(db,allSpec("dispatches",[{key:"token",op:"eq",value:token}]),tx);
   const d=offers[0];
   if(!d||d.status!=="offered"||d.accepted_at||Date.parse(d.expires_at)<=Date.now())throw Error("This job is filled or the link has expired");
   const inc=await getRecord(db,"incidents",d.incident_id,tx);
   if(!inc||inc.status!=="sos_received")throw Error("This job is filled");
   const all=await readRows(db,allSpec("dispatches",[{key:"incident_id",op:"eq",value:inc.id}]),tx);
   const now=new Date().toISOString();
   tx.update(collection(db,"dispatches").doc(d.id),{status:"accepted",accepted_at:now});
   for(const other of all)if(other.id!==d.id&&other.status==="offered")tx.update(collection(db,"dispatches").doc(other.id),{status:"filled"});
   tx.set(collection(db,"incidents").doc(inc.id),updateRow("incidents",inc,{assigned_vendor_id:d.vendor_id,eta_at:eta,status:"vendor_dispatched"}));
   const log=makeRow("incident_logs",{incident_id:inc.id,actor:"Vendor",message:"Vendor accepted dispatch and set ETA"});tx.create(collection(db,"incident_logs").doc(log.id),log);
   return inc.id;
  });
  return {data:id,error:null};
 }catch(e:any){return errorResult(e.message);}
}
export async function ensureFounder(user:any,db=sosFirestore()):Promise<Row|null>{
 if(!ownerMatches(user.id,process.env.VELOZ_SOS_OWNER_UID))return null;
 return db.runTransaction(async tx=>{
  const root=rootRef(db),data=await tx.get(root),old=await getRecord(db,"profiles",user.id,tx);
  if(data.exists&&data.data()?.founder_uid&&data.data()?.founder_uid!==user.id)throw Error("SOS founder is already configured");
  if(old&&old.role!=="super_admin")throw Error("Founder role needs verification");
  const row=old||makeRow("profiles",{id:user.id,email:user.email,display_name:user.name||"HQ Admin",role:"super_admin",email_verified:!!user.email_verified});
  tx.set(root,{founder_uid:user.id},{merge:true});if(!old)tx.create(collection(db,"profiles").doc(row.id),row);
  return row;
 });
}
export async function registerAccount(user:any,b:Row,role:string,db=sosFirestore()):Promise<Row>{
 return db.runTransaction(async tx=>{
  const existing=await getRecord(db,"profiles",user.id,tx);
  if(existing)throw Error("This Firebase account already has a Veloz SOS profile. Sign in instead.");
  if(ownerMatches(user.id,process.env.VELOZ_SOS_OWNER_UID))throw Error("Founder must use founder sign-in, not registration");
  const name=String(role==="dispatcher"?b.companyName:b.fullName).trim();
  const t=makeRow("tenants",{name,tenant_type:"commercial",status:"active",label:role==="dispatcher"?null:role});
  const p=makeRow("profiles",{id:user.id,email:user.email,display_name:role==="dispatcher"?b.displayName||null:name,role,tenant_id:t.id,email_verified:!!user.email_verified,
   ...(role==="dispatcher"?{}:{full_name:name,phone:b.phone,truck_class:role==="commercial_driver"?b.truckClass:null,vehicle_type:role==="consumer_driver"?b.vehicleType:null,has_trailer_default:role==="commercial_driver"&&!!b.hasTrailerDefault})});
  tx.create(collection(db,"tenants").doc(t.id),t);tx.create(collection(db,"profiles").doc(p.id),p);
  return t;
 });
}
export async function acceptInvite(user:any,token:string,displayName:string,db=sosFirestore()){
 if(!/^[a-f0-9]{48}$/.test(token))throw Error("Invalid invite");
 return db.runTransaction(async tx=>{
  const inv=(await readRows(db,allSpec("invites",[{key:"token",op:"eq",value:token}]),tx))[0];
  if(!inv||inv.accepted_at||Date.parse(inv.expires_at)<=Date.now())throw Error("Invite not found, expired or already used");
  if(String(inv.email).toLowerCase()!==String(user.email).toLowerCase())throw Error("Sign in using the email this invitation was issued to");
  if(!user.email_verified)throw Error("Verify your Firebase email before accepting this invitation.");
  const existing=await getRecord(db,"profiles",user.id,tx);
  if(existing)throw Error("Account already has an SOS profile");
  const tenant=await getRecord(db,"tenants",inv.tenant_id,tx);
  if(!tenant||tenant.status==="suspended"||!["state_admin","county_admin","dispatcher","driver","vendor"].includes(inv.role))throw Error("Invalid tenant invitation");
  const row=makeRow("profiles",{id:user.id,email:user.email,display_name:displayName||null,role:inv.role,tenant_id:inv.tenant_id,vendor_id:inv.vendor_id||null,email_verified:!!user.email_verified});
  tx.create(collection(db,"profiles").doc(row.id),row);
  tx.update(collection(db,"invites").doc(inv.id),{accepted_at:new Date().toISOString()});
  if(tenant.status==="invited")tx.update(collection(db,"tenants").doc(tenant.id),{status:"active"});
  return row;
 });
}
export function serviceClient(){
 return {from:(t:string)=>new Query(t,s=>execute(s)),rpc:async(name:string,args:Row)=>name==="accept_dispatch"?acceptDispatch(args.p_token,args.p_eta):errorResult("Unsupported operation"),
 storage:{from:(bucket:string)=>({upload:async(path:string,buf:Buffer,options?:{contentType?:string;upsert?:boolean})=>{
  try{if(!["vendor-docs","part-photos"].includes(bucket)||!safeId(path)||buf.length>10*1024*1024||!(/^(image\/|application\/pdf$)/.test(options?.contentType||"")))throw Error("Invalid file");
   await sosStorage().bucket().file("veloz_sos/"+bucket+"/"+path).save(buf,{resumable:false,metadata:{contentType:options?.contentType,cacheControl:"private, no-store"},preconditionOpts:{ifGenerationMatch:0}});
   return {data:{path},error:null};}catch(e:any){return errorResult(e.message);}
 }})}};
}
