import { createFileRoute } from "@tanstack/react-router";
import { authedUser, json } from "@/server/db";

// Geocodes a patrol unit's area label (e.g. "I-15 Las Vegas, NV") via OpenStreetMap
// Nominatim so the unit can be pinned on the Live Operations Map. Signed-in users only.
export const Route = createFileRoute("/api/geocode")({ server:{ handlers:{
  POST: async({request})=>{
    const user=await authedUser(request); if(!user) return json({ok:false,error:"Sign in required"},401);
    const b:any=await request.json().catch(()=>({}));
    const q=String(b.q||"").trim().slice(0,160);
    if(!q) return json({ok:false,error:"No area label given"},400);
    try{
      const r=await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`,{headers:{"User-Agent":"VelozSOS/1.0 patrol-unit geocoding","Accept-Language":"en"}});
      if(!r.ok) return json({ok:false,error:"Location lookup failed"},502);
      const hits:any[]=await r.json();
      const h=hits?.[0]; if(!h) return json({ok:false,error:"No location match for that area label"});
      const lat=Number(h.lat), lng=Number(h.lon);
      if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180) return json({ok:false,error:"No location match for that area label"});
      return json({ok:true,lat,lng,display_name:String(h.display_name||q)});
    }catch{ return json({ok:false,error:"Location lookup failed"},502); }
  }
}}})
