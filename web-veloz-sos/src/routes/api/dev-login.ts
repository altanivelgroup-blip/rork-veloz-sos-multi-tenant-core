import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
// @ts-ignore - provided by the Cloudflare Vite plugin in the worker
import { env as cfEnv } from "cloudflare:workers";
import { anonKey, json, publicUrl } from "@/server/db";
function getEnv(name:string){ try{ const e:any=cfEnv||{}; if(e[name]) return e[name]; }catch{} return (process.env as any)?.[name]; }
// Founder/Dev one-click sign-in for the seeded demo accounts.
// Disabled unless DEV_ROLE_SWITCHER=true (server env). Passwords never leave the server.
const ACCOUNTS: Record<string,{email:string;pwEnv:string;path:string}> = {
  super_admin:{ email:"hq@velozos.com", pwEnv:"FOUNDER_HQ_PASSWORD", path:"/hq/command-center" },
  state_admin:{ email:"nevada@velozos.com", pwEnv:"DEV_STATE_PASSWORD", path:"/state/command-center" },
  county_admin:{ email:"clark@velozos.com", pwEnv:"DEV_COUNTY_PASSWORD", path:"/county/command-center" },
  dispatcher:{ email:"fleet@velozos.com", pwEnv:"DEV_FLEET_PASSWORD", path:"/fleet/dashboard" },
};
export const Route = createFileRoute("/api/dev-login")({ server:{ handlers:{ POST: async({request})=>{
  if(String(getEnv("DEV_ROLE_SWITCHER")||"")!=="true") return json({error:"Dev role switcher is disabled"},403);
  const b:any=await request.json().catch(()=>({}));
  const acct=ACCOUNTS[String(b.role||"")];
  if(!acct) return json({error:"Unknown role"},400);
  const password=String(getEnv(acct.pwEnv)||"");
  if(!password) return json({error:"Seeded account password not configured"},500);
  const c=createClient(publicUrl(), anonKey(), {auth:{persistSession:false}});
  const {data,error}=await c.auth.signInWithPassword({email:acct.email,password});
  if(error||!data.session) return json({error:"Dev sign-in failed"},401);
  return json({ access_token:data.session.access_token, refresh_token:data.session.refresh_token, expires_in:data.session.expires_in, role:b.role, path:acct.path });
}}}})
