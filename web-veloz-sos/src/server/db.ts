import {verifyFirebaseUser} from "./firebase-admin";
import {serviceClient,actorOf} from "./sos-store";
import {sosFirestore} from "./firebase-admin";
export {serviceClient};
export async function authedUser(req:Request){const u=await verifyFirebaseUser(req);return u?{...u,id:u.uid}:null;}
export async function profileOf(id:string){return (await actorOf(sosFirestore(),id)).profile;}
export function json(body:any,status=200){return Response.json(body,{status,headers:{"Cache-Control":"no-store"}});}
export function isStripeConnected(){return !!process.env.STRIPE_SECRET_KEY;}
export function isTwilioConnected(){return !!(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN);}
export function capRateCard(rc:any){ const out:any={}; for(const k of ["callout_fee","hourly_rate","hookup_fee","trailer_addon_fee","per_mile_rate","winch_rate","goa_fee"]){ const v=rc?.[k]; out[k]=(v===""||v==null)?null:Math.max(0,Number(v)||0);} let pct=rc?.after_hours_pct; out.after_hours_pct=(pct===""||pct==null)?null:Math.min(35,Math.max(0,Number(pct)||0)); return out; }
