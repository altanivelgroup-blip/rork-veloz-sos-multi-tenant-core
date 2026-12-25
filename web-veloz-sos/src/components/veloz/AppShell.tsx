import { useEffect, useState, useRef } from "react";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, signOut as fbSignOut, type User } from "firebase/auth";
import { firebaseServices } from "@/lib/firebase";
import { sosApi, type Profile, type Tenant } from "@/lib/sos-data";
import { Console } from "./Console";
import { DriverSos } from "./DriverSos";
import { Badge, Btn, inputCls, labelCls, LogoFull } from "./ui";

export function AppShell({mode}:{mode:"console"|"driver"}){
  const [user,setUser]=useState<any>(null); const [profile,setProfile]=useState<Profile|null>(null); const [tenant,setTenant]=useState<Tenant|null>(null);
  const [loading,setLoading]=useState(true); const [integ,setInteg]=useState({stripe:false,twilio:false});
  const [form,setForm]=useState({email:"",password:"",name:"",company:"",phone:"",truckClass:"class7_8_semi",vehicleType:"light_pickup",hasTrailer:false}); const [kind,setKind]=useState<"signin"|"commercial"|"commercial_driver"|"consumer_driver"|"invite">("signin");
  const [err,setErr]=useState(""); const [busy,setBusy]=useState(false);
  const params=new URLSearchParams(typeof location!=="undefined"?location.search:""); const inviteToken=params.get("invite")||""; const guestParam=params.get("guest")==="1";
  useEffect(()=>{ if(inviteToken) setKind("invite"); },[inviteToken]);
  const generation=useRef(0);
  async function refresh(u:User|null){
    const current=++generation.current;
    setUser(u&&!u.isAnonymous?u:null);setProfile(null);setTenant(null);
    try{
      if(u&&!u.isAnonymous){const session=await sosApi("/api/sos-session");if(current!==generation.current)return;setProfile(session.profile);setTenant(session.tenant);}
    }catch(e:any){if(current===generation.current)setErr(e.message);}
    finally{if(current===generation.current)setLoading(false);}
  }
  useEffect(()=>{let stop=()=>{};try{stop=onAuthStateChanged(firebaseServices().auth,u=>{void refresh(u);});}catch(e:any){setErr(e.message);setLoading(false);}fetch("/api/integrations-status").then(r=>r.json()).then(setInteg).catch(()=>{});return()=>{generation.current++;stop();};},[]);
  async function submit(e:any){e.preventDefault();setErr("");setBusy(true);
    try{
      const {auth}=firebaseServices();let u:User;
      if(kind==="signin"){u=(await signInWithEmailAndPassword(auth,form.email,form.password)).user;}
      else{
        try{u=(await createUserWithEmailAndPassword(auth,form.email,form.password)).user;}
        catch(e:any){if(e.code!=="auth/email-already-in-use")throw e;u=(await signInWithEmailAndPassword(auth,form.email,form.password)).user;}
        if(kind==="commercial")await sosApi("/api/register-commercial",{companyName:form.company,displayName:form.name});
        if(kind==="commercial_driver"||kind==="consumer_driver")await sosApi("/api/register-driver",{role:kind,fullName:form.name,phone:form.phone,truckClass:form.truckClass,vehicleType:form.vehicleType,hasTrailerDefault:form.hasTrailer});
        if(kind==="invite"){await u.reload();if(!u.emailVerified){await sendEmailVerification(u);throw Error("Verification email sent. Verify your email, then return to this invitation.");}await u.getIdToken(true);await sosApi("/api/accept-invite",{token:inviteToken,displayName:form.name});}
      }
      await refresh(u);
    }catch(e:any){setErr(e.message);}finally{setBusy(false);}
  }
  async function signOut(){await fbSignOut(firebaseServices().auth);await refresh(null);}
  async function deleteAccount(){if(!confirm("Remove your SOS profile? Your shared VelozOS Firebase account will remain."))return;try{await sosApi("/api/delete-account");await signOut();}catch(e:any){alert(e.message);}}

  if(loading) return <div className="min-h-screen bg-[#F3F5F9] flex items-center justify-center"><img src="/icon.png" className="h-16 w-16 rounded-xl" alt="Veloz SOS"/></div>;

  if(!user||!profile){
    if(mode==="driver"&&guestParam) return <DriverSos profile={{id:"",email:null,display_name:null,role:"consumer_driver",tenant_id:null,vendor_id:null,patrol_unit_id:null,email_verified:false} as Profile} onSignOut={async()=>{}} guest/>;
    return <div className="min-h-screen bg-[#0F172A] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex justify-center"><LogoFull className="w-64 max-w-full"/></div>
        <form onSubmit={submit} className="bg-white rounded-lg shadow-xl p-6 mt-6 space-y-3">
          <h1 className="text-xl font-extrabold text-[#0F172A]">{kind==="commercial"?"Register your carrier — $0/month":kind==="commercial_driver"?"Truck driver — free sign-up":kind==="consumer_driver"?"Regular driver — free sign-up":kind==="invite"?"Accept your invitation":"Sign in to Veloz SOS"}</h1>
          {err&&<p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-2">{err}</p>}
          {kind!=="signin"&&<><div><label className={labelCls}>Your name</label><input className={inputCls} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required/></div>
          {kind==="commercial"&&<div><label className={labelCls}>Company name</label><input className={inputCls} value={form.company} onChange={e=>setForm({...form,company:e.target.value})} required/></div>}
          {(kind==="commercial_driver"||kind==="consumer_driver")&&<>
            <div><label className={labelCls}>Phone</label><input className={inputCls} type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} required placeholder="For dispatch texts/calls"/></div>
            {kind==="commercial_driver"&&<><div><label className={labelCls}>Truck class</label><select className={inputCls} value={form.truckClass} onChange={e=>setForm({...form,truckClass:e.target.value})}><option value="class3_5_dually_hotshot">Class 3–5 Dually / Hotshot</option><option value="box_truck">Box Truck</option><option value="class7_8_semi">Class 7–8 Semi</option></select></div>
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.hasTrailer} onChange={e=>setForm({...form,hasTrailer:e.target.checked})}/> Usually pulling a trailer</label>
            <p className="text-[11px] text-slate-400">Optional card on file for the $150 flat commercial SOS dispatch — Stripe is not connected yet, so no card is taken or charged today.</p></>}
            {kind==="consumer_driver"&&<><div><label className={labelCls}>Vehicle</label><select className={inputCls} value={form.vehicleType} onChange={e=>setForm({...form,vehicleType:e.target.value})}><option value="car">Car</option><option value="suv">SUV</option><option value="light_pickup">Light Pickup</option></select></div>
            <p className="text-[11px] text-slate-400">Free nationwide roadside SOS. Dispatch is a $45 passenger / $150 commercial coordination fee (or state corridor assistance) — charged only once payments are connected.</p></>}
          </>}</>}
          <div><label className={labelCls}>Email</label><input className={inputCls} type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required/></div>
          <div><label className={labelCls}>Password</label><input className={inputCls} type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required/></div>
                    <Btn type="submit" className="w-full py-2.5" disabled={busy}>{busy?"Please wait…":kind==="signin"?"Sign in":kind==="commercial"?"Create carrier account":kind==="commercial_driver"?"Create driver account — free":kind==="consumer_driver"?"Create driver account — free":"Accept invite & create account"}</Btn>
          {kind==="signin"&&<div className="space-y-2 pt-1">
            <button type="button" onClick={()=>setKind("commercial_driver")} className="w-full bg-[#0F172A] text-white rounded-md py-2.5 font-semibold">I'm a truck driver (owner-operator) — sign up free</button>
            <button type="button" onClick={()=>setKind("consumer_driver")} className="w-full bg-white border-2 border-[#0F172A] text-[#0F172A] rounded-md py-2.5 font-semibold">I'm a regular driver — sign up free</button>
            <a href="/driver?guest=1" className="block w-full text-center bg-[#EF4444] text-white rounded-md py-2.5 font-bold">Quick Guest SOS — stranded now?</a>
            <p className="text-[11px] text-slate-400 text-center">Guest SOS needs only a phone number (SMS verification isn't connected yet, so the number shows as unverified).</p>
          </div>}
<div className="flex justify-between text-sm pt-1">
            <button type="button" className="text-[#2563EB] font-semibold" onClick={()=>setKind(kind==="signin"?"commercial":"signin")}>{kind==="signin"?"New carrier? Register free":"Back to sign in"}</button>
            {kind==="signin"&&<a href="/register-vendor" className="text-[#2563EB] font-semibold">Register a tow shop →</a>}
          </div>
          {user&&!profile&&<div className="border-t pt-3"><p className="text-xs text-slate-500">Signed in to Firebase as {user.email}. If you do not have a SOS profile, register as a driver or carrier, or contact HQ for administrative access.</p><button type="button" className="underline text-sm" onClick={signOut}>Sign out</button></div>}
        </form>
      </div></div>;
  }
  if(profile.role==="driver"||profile.role==="commercial_driver"||profile.role==="consumer_driver") return <DriverSos profile={profile} onSignOut={signOut}/>;
  if(mode==="driver") return <DriverSos profile={profile} onSignOut={signOut}/>;
  return <div>
    <Console profile={profile} tenant={tenant} integrations={integ} onSignOut={signOut}/>
    <footer className="max-w-7xl mx-auto px-4 pb-8 flex gap-4 text-xs text-slate-400"><span>Veloz SOS · {integ.stripe?"Stripe connected":"Stripe not connected"} · {integ.twilio?"Twilio connected":"Texting not connected"}</span><button className="underline" onClick={deleteAccount}>Delete my account</button><span>Drivers: <a className="underline" href="/driver">Driver SOS page</a></span></footer>
  </div>;
}
