import {afterAll, beforeAll, describe,it,expect} from "vitest";
import {initializeApp,deleteApp,type App} from "firebase-admin/app";
import {getFirestore,type Firestore} from "firebase-admin/firestore";
import {acceptDispatch,actorOf,ensureFounder,execute,registerAccount,acceptInvite,getRecord} from "./sos-store";
import {Query} from "../lib/sos-query";
import {randomUUID} from "node:crypto";
// Explicit opt-in to a localhost emulator, never the production Firebase project.
const enabled=process.env.FIRESTORE_EMULATOR_HOST==="127.0.0.1:8187"&&process.env.SOS_TEST_EMULATOR==="1";
describe.skipIf(!enabled)("Standalone SOS Firestore emulator",()=>{
 let app:App,db:Firestore;
 const founder={id:"test-owner-"+randomUUID(),email:"owner@example.test",email_verified:true};
 const driver={id:"test-driver-"+randomUUID(),email:"driver@example.test",email_verified:true};
 const other={id:"test-other-"+randomUUID(),email:"other@example.test",email_verified:true};
 const user=(uid?:string)=>({from:(t:string)=>new Query(t,s=>execute(s,uid,db))});
 let driverTenant:string,incident:string,token:string,secondToken:string,secondVendor:string;
 const previousOwner=process.env.VELOZ_SOS_OWNER_UID;
 beforeAll(async()=>{
  app=initializeApp({projectId:"demo-veloz-sos"},"sos-emulator-"+randomUUID());db=getFirestore(app);
  await db.recursiveDelete(db.collection("veloz_sos").doc("core"));
  process.env.VELOZ_SOS_OWNER_UID=founder.id;
 },30000);
 afterAll(async()=>{if(previousOwner===undefined)delete process.env.VELOZ_SOS_OWNER_UID;else process.env.VELOZ_SOS_OWNER_UID=previousOwner;if(app)await deleteApp(app);});
 it("bootstraps only configured founder and creates no shared identity",async()=>{
  expect(await ensureFounder(other,db)).toBeNull();
  expect((await ensureFounder(founder,db))?.role).toBe("super_admin");
  expect((await ensureFounder(founder,db))?.id).toBe(founder.id);
  expect((await db.collection("users").get()).empty).toBe(true);
 });
 it("creates driver and carrier accounts with scoped tenants",async()=>{
  const t=await registerAccount(driver,{fullName:"Driver",phone:"5550101",truckClass:"class3_5_dually_hotshot",hasTrailerDefault:true},"commercial_driver",db);driverTenant=t.id;
  await registerAccount(other,{companyName:"Other carrier",displayName:"Dispatcher"},"dispatcher",db);
  expect((await actorOf(db,driver.id)).profile?.tenant_id).toBe(driverTenant);
  await expect(registerAccount(driver,{companyName:"Upgrade"},"dispatcher",db)).rejects.toThrow("already");
 });
 it("writes one real SOS document across duplicate retries and blocks unrelated user",async()=>{
  const payload={client_id:randomUUID(),driver_id:driver.id,tenant_id:driverTenant,status:"sos_received",issue_type:"commercial_tire",lat:36,lng:-115,driver_tier:"commercial",dispatch_fee_amount:150};
  const a=await user(driver.id).from("incidents").upsert(payload,{onConflict:"client_id"}).select("*").single();
  expect(a.error).toBeNull();incident=a.data.id;
  const b=await user(driver.id).from("incidents").upsert(payload,{onConflict:"client_id"}).select("*").single();
  expect(b.data.id).toBe(incident);
  expect((await user(other.id).from("incidents").select("*").eq("id",incident)).data).toEqual([]);
  expect((await user(founder.id).from("incidents").select("*,tenants(name)").eq("id",incident).single()).data.tenants.name).toBe("Driver");
  const denied=await user(driver.id).from("incidents").update({status:"cleared"}).eq("id",incident);
  expect(denied.error).toBeTruthy();
 });
 it("imports vendors and atomically accepts only one dispatch",async()=>{
  const r=await user(founder.id).from("vendors").insert([{company_name:"Vendor A",status:"imported"},{company_name:"Vendor B",status:"imported"}]).select("*");expect(r.error).toBeNull();
  const [a,b]=r.data;secondVendor=b.id;
  const first=await user().from("dispatches").insert({incident_id:incident,vendor_id:a.id}).select("*").single();
  const second=await user().from("dispatches").insert({incident_id:incident,vendor_id:b.id}).select("*").single();token=first.data.token;secondToken=second.data.token;
  const eta=new Date(Date.now()+600000).toISOString();const results=await Promise.all([acceptDispatch(token,eta,db),acceptDispatch(secondToken,eta,db)]);
  expect(results.filter(x=>!x.error)).toHaveLength(1);
  const inc=await getRecord(db,"incidents",incident);expect(inc?.status).toBe("vendor_dispatched");expect([a.id,b.id]).toContain(inc?.assigned_vendor_id);
  const ds=await user().from("dispatches").select("*").eq("incident_id",incident);
  expect(ds.data.map((d:any)=>d.status).sort()).toEqual(["accepted","filled"]);
 });
 it("enforces cumulative repair approval and refuses premature clear",async()=>{
  expect((await user().from("estimates").insert({incident_id:incident,description:"First repair",amount:400})).error).toBeNull();
  expect((await user().from("estimates").insert({incident_id:incident,description:"Second repair",amount:200})).error?.message).toContain("photo");
  const est=await user().from("estimates").insert({incident_id:incident,description:"Second repair",amount:200,part_photo_path:"fixture.jpg"}).select("*").single();
  expect(est.data.approval_status).toBe("awaiting_dispatcher");
  expect((await user(founder.id).from("incidents").update({status:"cleared"}).eq("id",incident)).error?.message).toContain("awaits");
  await user().from("estimates").update({approval_status:"approved"}).eq("id",est.data.id);
  expect((await user(founder.id).from("incidents").update({status:"cleared"}).eq("id",incident)).error).toBeNull();
 });
 it("accepts an administrative invite only for its verified recipient",async()=>{
  const t=await user(founder.id).from("tenants").insert({name:"Nevada",tenant_type:"state_master",status:"invited"}).select("*").single();
  const inv=await user().from("invites").insert({email:"state@example.test",tenant_id:t.data.id,role:"state_admin"}).select("*").single();
  const u={id:"test-state-"+randomUUID(),email:"state@example.test",email_verified:true};
  await expect(acceptInvite({...u,email:"wrong@example.test"},inv.data.token,"State",db)).rejects.toThrow("email");
  await expect(acceptInvite({...u,email_verified:false},inv.data.token,"State",db)).rejects.toThrow("Verify");
  expect((await acceptInvite(u,inv.data.token,"State",db)).role).toBe("state_admin");
  await expect(acceptInvite(u,inv.data.token,"State",db)).rejects.toThrow("used");
 });
});
