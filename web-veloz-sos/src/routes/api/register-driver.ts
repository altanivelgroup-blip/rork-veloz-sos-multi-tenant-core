import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json, serviceClient } from "@/server/db";
const TRUCKS=["class3_5_dually_hotshot","box_truck","class7_8_semi"];
const VEHICLES=["car","suv","light_pickup"];
export const Route = createFileRoute("/api/register-driver")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const b:any=await request.json().catch(()=>({}));
  const role=String(b.role||"");
  if(!["commercial_driver","consumer_driver"].includes(role)) return json({error:"Invalid driver type"},400);
  const fullName=String(b.fullName||"").trim(); if(!fullName) return json({error:"Your name is required"},400);
  const phone=String(b.phone||"").trim(); if(!phone) return json({error:"Phone number is required"},400);
  if(role==="commercial_driver"&&!TRUCKS.includes(String(b.truckClass))) return json({error:"Pick your truck class"},400);
  if(role==="consumer_driver"&&!VEHICLES.includes(String(b.vehicleType))) return json({error:"Pick your vehicle type"},400);
  const s=serviceClient();
  const {data:tenant,error}=await s.from("tenants").insert({name:fullName,tenant_type:"commercial",status:"active",label:role}).select("*").single();
  if(error) return json({error:error.message},500);
  const {error:pErr}=await s.from("profiles").upsert({id:user.id,email:user.email,display_name:fullName,full_name:fullName,phone,role,tenant_id:tenant.id,
    truck_class:role==="commercial_driver"?b.truckClass:null, vehicle_type:role==="consumer_driver"?b.vehicleType:null,
    has_trailer_default:role==="commercial_driver"?!!b.hasTrailerDefault:false, email_verified:false});
  if(pErr) return json({error:pErr.message},500);
  return json({tenant,role});
}}}})
