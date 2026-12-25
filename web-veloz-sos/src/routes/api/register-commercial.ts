import {registerAccount} from "@/server/sos-store";
import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json } from "@/server/db";
export const Route = createFileRoute("/api/register-commercial")({ server:{ handlers:{ POST: async({request})=>{
  const user=await authedUser(request); if(!user) return json({error:"Sign in required"},401);
  const b:any=await request.json().catch(()=>({})); const company=String(b.companyName||"").trim(); if(!company) return json({error:"Company name required"},400);
  try{const tenant=await registerAccount(user,{...b,companyName:company},"dispatcher");return json({tenant});}catch(e:any){return json({error:e.message},400);}
}}}})
