import {registerAccount} from "@/server/sos-store";
import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json } from "@/server/db";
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
  try{const tenant=await registerAccount(user,{...b,fullName,phone},role);return json({tenant,role});}catch(e:any){return json({error:e.message},400);}
}}}})
