import { createClient } from "@supabase/supabase-js";
// @ts-ignore - provided by the Cloudflare Vite plugin in the worker
import { env as cfEnv } from "cloudflare:workers";
function getEnv(name:string){ try{ const e:any=cfEnv||{}; if(e[name]) return e[name]; }catch{} return (process.env as any)?.[name]; }
export function publicUrl(){ return getEnv("VITE_SUPABASE_URL")||getEnv("EXPO_PUBLIC_SUPABASE_URL")||""; }
export function anonKey(){ return getEnv("VITE_SUPABASE_ANON_KEY")||getEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY")||""; }
export function serviceClient(){ const k=getEnv("SUPABASE_SERVICE_ROLE_KEY"); const url=publicUrl(); if(!url) throw new Error("Backend not configured"); return createClient(url, k||anonKey(), {auth:{persistSession:false}}); }
export async function authedUser(req:Request){ const auth=req.headers.get("authorization")||""; const c=createClient(publicUrl(), anonKey(), {global:{headers:{Authorization:auth}}, auth:{persistSession:false}}); const {data:u}=await c.auth.getUser(); return u?.user||null; }
export async function profileOf(userId:string){ const s=serviceClient(); const {data}=await s.from("profiles").select("*").eq("id",userId).maybeSingle(); return data; }
export function json(body:any,status=200){ return Response.json(body,{status}); }
export function isStripeConnected(){ return !!getEnv("STRIPE_SECRET_KEY"); }
export function isTwilioConnected(){ return !!(getEnv("TWILIO_ACCOUNT_SID")&&getEnv("TWILIO_AUTH_TOKEN")); }
export function capRateCard(rc:any){ const out:any={}; for(const k of ["callout_fee","hourly_rate","hookup_fee","trailer_addon_fee","per_mile_rate","winch_rate","goa_fee"]){ const v=rc?.[k]; out[k]=(v===""||v==null)?null:Math.max(0,Number(v)||0);} let pct=rc?.after_hours_pct; out.after_hours_pct=(pct===""||pct==null)?null:Math.min(35,Math.max(0,Number(pct)||0)); return out; }
