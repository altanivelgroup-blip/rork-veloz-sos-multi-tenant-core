import { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { Maximize2, Minimize2 } from "lucide-react";
import { STATE_POLYGONS, STATE_LIST, STATE_NAMES } from "./statePolygons";

// Tenant-scoped live operations map: darkened Esri satellite + Interstate shields by default
// (Tactical Dark / Daylight Street switchable in the LAYERS panel; owner-supplied Stadia tile
// key with Esri/OSM fallbacks on tileerror.
// Data arrives already RLS-filtered from the console; this component additionally
// centers/zooms by role and filters vendor pins to the visible geography.
const STATE_VIEWS: Record<string,{center:[number,number];zoom:number;bounds:[[number,number],[number,number]]}> = {
  NV:{center:[38.997,-117.02],zoom:6,bounds:[[35.0018,-120.0057],[42.0022,-114.0396]]},
  TX:{center:[31.9686,-99.9018],zoom:6,bounds:[[25.8,-106.65],[36.5,-93.5]]},
  CA:{center:[37.184,-119.57],zoom:6,bounds:[[32.53,-124.4],[42.01,-114.13]]},
  AZ:{center:[34.05,-111.66],zoom:6,bounds:[[31.33,-114.82],[37.0,-109.05]]},
  FL:{center:[28.6,-82.7],zoom:6,bounds:[[24.4,-87.6],[31.0,-80.03]]},
  CO:{center:[39.0,-105.55],zoom:6,bounds:[[37.0,-109.05],[41.0,-102.04]]},
  UT:{center:[39.3,-111.66],zoom:6,bounds:[[37.0,-114.05],[42.0,-109.05]]},
};
const US_VIEW={center:[39.8283,-98.5795] as [number,number],zoom:4};
function centroid(points:{lat:number;lng:number}[]){ if(!points.length) return null; return [points.reduce((a,p)=>a+p.lat,0)/points.length, points.reduce((a,p)=>a+p.lng,0)/points.length] as [number,number]; }
function inBounds(lat:number,lng:number,b:[[number,number],[number,number]]){ return lat>=b[0][0]&&lat<=b[1][0]&&lng>=b[0][1]&&lng<=b[1][1]; }
function boundsOf(cb:any):[[number,number],[number,number]]|null{ if(!cb) return null; const minLat=Number(cb.minLat),minLng=Number(cb.minLng),maxLat=Number(cb.maxLat),maxLng=Number(cb.maxLng); if(![minLat,minLng,maxLat,maxLng].every(Number.isFinite)) return null; return [[minLat,minLng],[maxLat,maxLng]]; }
function pointInPolygon(lat:number,lng:number,ring:[number,number][]){ let inside=false; for(let i=0,j=ring.length-1;i<ring.length;j=i++){ const [yi,xi]=ring[i],[yj,xj]=ring[j]; if(((yi>lat)!==(yj>lat))&&(lng<(xj-xi)*(lat-yi)/(yj-yi)+xi)) inside=!inside; } return inside; }
function polygonBounds(rings:[number,number][][]):[[number,number],[number,number]]|null{ let mnLa=Infinity,mnLo=Infinity,mxLa=-Infinity,mxLo=-Infinity; for(const ring of rings) for(const [la,lo] of ring){ if(la<mnLa)mnLa=la; if(la>mxLa)mxLa=la; if(lo<mnLo)mnLo=lo; if(lo>mxLo)mxLo=lo; } return Number.isFinite(mnLa)?[[mnLa,mnLo],[mxLa,mxLo]]:null; }
// Any state_master tenant resolves dynamically from its state_code polygon (all 48 contiguous states).
function stateViewFor(codeRaw:string,label:string){
  const code=String(codeRaw||"").toUpperCase(); const rings=STATE_POLYGONS[code]; const b=rings?polygonBounds(rings):null;
  if(b) return {center:[(b[0][0]+b[1][0])/2,(b[0][1]+b[1][1])/2] as [number,number],zoom:6,bounds:b,code,label,lock:true};
  const sv=STATE_VIEWS[code]; if(sv) return {...sv,code,label,lock:true};
  return null;
}

export function LiveOpsMap({incidents,vendors,patrols,profile,tenant,inspectTenant,aids,sel,onSelect,tenants,onProvisionState}:any){
  const ref=useRef<HTMLDivElement|null>(null); const mapRef=useRef<any>(null); const layerRef=useRef<any>(null); const LRef=useRef<any>(null);
  const [layers,setLayers]=useState({sos:true,vendors:true,patrols:true});
  const [baseMode,setBaseMode]=useState<"satellite"|"dark"|"daylight">("satellite");
  const baseModeRef=useRef(baseMode);
  const [isExpanded,setIsExpanded]=useState(false);
  const baseRef=useRef<any>(null);
  const onResizeRef=useRef<(()=>void)|null>(null);
  const wheelGuardRef=useRef<{el:HTMLElement;fn:(e:WheelEvent)=>void}|null>(null);
  const resizeObsRef=useRef<ResizeObserver|null>(null);
  const [hqTenantId,setHqTenantId]=useState(""); // HQ preview only, never changes access: "" = all HQ, "tenant:<id>" = active tenant, "state:<CODE>" = demo territory
  const hqDemoCode=hqTenantId.startsWith("state:")?hqTenantId.slice(6):null;
  const hqTenantSelId=hqTenantId.startsWith("tenant:")?hqTenantId.slice(7):null;
  const isHqSwitcher=profile?.role==="super_admin"&&!inspectTenant;
  const [pillOpen,setPillOpen]=useState(false); // tenant pill: compact by default, expands on click, collapses on select
  const viewKey=`${profile?.role}|${inspectTenant?.id||tenant?.id||""}|${hqTenantId}`;
  const view:any=useMemo(()=>{
    const eff=inspectTenant||tenant;
    // HQ switcher: preview an active tenant's state, or any of the 48 states as an unassigned territory demo.
    if(profile?.role==="super_admin"&&!inspectTenant&&hqDemoCode){
      const sv=stateViewFor(hqDemoCode,`${STATE_NAMES[hqDemoCode]||hqDemoCode} — HQ preview`);
      if(sv) return sv;
    }
    if(profile?.role==="super_admin"&&!inspectTenant&&hqTenantSelId){
      const st=(tenants||[]).find((t:any)=>t.id===hqTenantSelId);
      if(st){
        const sv=stateViewFor(st.state_code||"",`${st.name} — HQ preview`);
        if(sv) return sv;
        const c=centroid((incidents||[]).filter((i:any)=>i.tenant_id===st.id&&i.lat!=null).map((i:any)=>({lat:i.lat,lng:i.lng})));
        return {center:c||US_VIEW.center,zoom:c?7:5,label:`${st.name} — HQ preview`};
      }
    }
    if(profile?.role!=="super_admin"||inspectTenant){
      if(eff?.tenant_type==="county_sub"){
        const b=boundsOf(eff.corridor_bounds);
        if(b) return {center:[(b[0][0]+b[1][0])/2,(b[0][1]+b[1][1])/2] as [number,number],zoom:9,bounds:b,label:eff.name,geo:true};
        if(/clark/i.test(eff.name||"")) return {center:[36.1699,-115.1398] as [number,number],zoom:9,bounds:[[35.7,-115.7],[36.9,-114.05]] as [[number,number],[number,number]],label:eff.name};
        const c=centroid(incidents.filter((i:any)=>i.lat!=null).map((i:any)=>({lat:i.lat,lng:i.lng})));
        return {center:c||US_VIEW.center,zoom:c?9:5,label:eff?.name||"County"};
      }
      if(eff?.tenant_type==="state_master"){
        const sv=stateViewFor(eff.state_code||"",eff.name);
        if(sv) return sv;
        const c=centroid(incidents.filter((i:any)=>i.lat!=null).map((i:any)=>({lat:i.lat,lng:i.lng})));
        return {center:c||US_VIEW.center,zoom:6,label:eff.name};
      }
    }
    if(profile?.role==="super_admin"&&!inspectTenant) return {...US_VIEW,label:"United States — all tenants"};
    const c=centroid(incidents.filter((i:any)=>i.lat!=null).map((i:any)=>({lat:i.lat,lng:i.lng})));
    return {center:c||US_VIEW.center,zoom:c?8:5,label:eff?.name||"Your area"};
  },[profile?.role,tenant?.id,inspectTenant?.id,incidents.length,hqTenantId,tenants]); // eslint-disable-line react-hooks/exhaustive-deps

  const effTenant=inspectTenant||tenant;
  const aidActive=(aids||[]).some((a:any)=>a.active&&new Date(a.ends_at)>new Date()&&(a.county_tenant_ids||[]).includes(effTenant?.id));
  // Strict geography: locked state views (and real county corridors) hide every pin outside the bounds.
  const geoBounds=(view.lock||view.geo)?view.bounds:null;
  const statePoly=(view.lock&&view.code)?STATE_POLYGONS[view.code]:null;
  const geoContains=(lat:number,lng:number)=>statePoly?(Array.isArray(statePoly[0])?statePoly.some((r:any)=>pointInPolygon(lat,lng,r)):pointInPolygon(lat,lng,statePoly as any)):(!geoBounds||inBounds(lat,lng,geoBounds));
  const vendorPins=(vendors||[]).filter((v:any)=>v.status==="approved"&&v.lat!=null&&geoContains(v.lat,v.lng));
  const sosPins=(incidents||[]).filter((i:any)=>i.status!=="cleared"&&i.lat!=null&&geoContains(i.lat,i.lng));
  const patrolPins=(patrols||[]).filter((u:any)=>(u as any).lat!=null&&geoContains((u as any).lat,(u as any).lng));

  function applyBaseMode(mode:string){
    const map=mapRef.current; if(!map||!baseRef.current) return;
    Object.values(baseRef.current).flat().forEach((l:any)=>{ if(map.hasLayer(l)) map.removeLayer(l); });
    ((baseRef.current as any)[mode]||[]).forEach((l:any)=>l.addTo(map));
  }

  // init map once per view scope
  useEffect(()=>{
    let cancelled=false;
    void (async()=>{
      const L=(await import("leaflet")).default; if(cancelled||!ref.current) return; LRef.current=L;
      if(mapRef.current){ mapRef.current.remove(); mapRef.current=null; }
      baseRef.current=null;
      const map=L.map(ref.current,{scrollWheelZoom:true,zoomControl:false}).setView(view.center,view.zoom);
      // Base layers created once per scope; the LAYERS switcher toggles them without recreating the map.
      // Satellite mode: darkened Esri imagery + Transportation overlay (bright yellow/white Interstates
      // and official shields) + Boundaries & Places labels, stacked in overlayPane at zIndex 450/460.
      const satBase=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{attribution:"Esri World Imagery",maxZoom:18,className:"veloz-sat-darken"});
      const satTrans=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",{attribution:"Esri World Transportation",maxZoom:18,pane:"overlayPane",zIndex:450,className:"veloz-trans-pop"});
      const satLabels=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Reference_Overlay/MapServer/tile/{z}/{y}/{x}",{attribution:"Esri reference overlay",maxZoom:18,pane:"overlayPane",zIndex:460,opacity:0.95});
      const STADIA_KEY="250fe88f-fd91-465e-bfe6-2826c192ba04";
      const darkBase=L.tileLayer(`https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png?api_key=${STADIA_KEY}`,{attribution:"© Stadia Maps © OpenStreetMap contributors",maxZoom:20});
      const dayBase=L.tileLayer(`https://tiles.stadiamaps.com/tiles/osm_bright/{z}/{x}/{y}{r}.png?api_key=${STADIA_KEY}`,{attribution:"© Stadia Maps © OpenStreetMap contributors",maxZoom:20});
      // Zero-key fallbacks swap in on the first tileerror (bad key/quota/network) — never a watermark.
      const darkFallbackBase=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",{attribution:"Esri Dark Gray Canvas",maxZoom:18});
      const darkFallbackTrans=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",{attribution:"Esri World Transportation",maxZoom:18,pane:"overlayPane",zIndex:450,className:"veloz-trans-pop"});
      const dayFallback=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"© OpenStreetMap contributors",maxZoom:19});
      darkBase.on("tileerror",()=>{ if(map.hasLayer(darkBase)){ map.removeLayer(darkBase); darkFallbackBase.addTo(map); darkFallbackTrans.addTo(map); } });
      dayBase.on("tileerror",()=>{ if(map.hasLayer(dayBase)){ map.removeLayer(dayBase); dayFallback.addTo(map); } });
      baseRef.current={satellite:[satBase,satTrans,satLabels],dark:[darkBase],daylight:[dayBase],darkFallback:[darkFallbackBase,darkFallbackTrans],daylightFallback:[dayFallback]};
      mapRef.current=map;
      applyBaseMode(baseModeRef.current);
      // Wheel/trackpad over the map zooms the map (Leaflet handler) and must not scroll the page:
      // non-passive preventDefault on the canvas only — propagation untouched, +/- buttons unaffected.
      const wheelGuard=(e:WheelEvent)=>{ e.preventDefault(); };
      map.getContainer().addEventListener("wheel",wheelGuard,{passive:false});
      wheelGuardRef.current={el:map.getContainer(),fn:wheelGuard};
      if(view.lock&&view.bounds){
        map.fitBounds(view.bounds,{padding:[20,20]});
        map.setMaxBounds(L.latLngBounds(view.bounds)); map.options.maxBoundsViscosity=1.0; map.setMinZoom(map.getZoom());
        const polyRings=view.code?STATE_POLYGONS[view.code]:null;
        if(polyRings&&polyRings.length){
          // True state polygon mask: darken everything outside the real border (0.78 navy), outline each ring.
          // Mask lives in markerPane so it stays above the overlayPane highway/label tiles while
          // beacon markers (added later, same pane) still render on top.
          L.polygon([[[-90,-180],[-90,180],[90,180],[90,-180]],...polyRings],{color:"transparent",fillColor:"#0F172A",fillOpacity:0.78,interactive:false,pane:"markerPane"}).addTo(map);
          polyRings.forEach((ring:any)=>L.polygon(ring,{color:"#60A5FA",weight:2,fillColor:"#1D4ED8",fillOpacity:0.05,interactive:false,pane:"markerPane"}).addTo(map));
        } else {
          const [[sLa,sLo],[nLa,nLo]]=view.bounds;
          L.polygon([[[-90,-180],[-90,180],[90,180],[90,-180]],[[sLa,sLo],[sLa,nLo],[nLa,nLo],[nLa,sLo]]],{color:"transparent",fillColor:"#0F172A",fillOpacity:0.78,interactive:false,pane:"markerPane"}).addTo(map);
        }
      }
      if(view.bounds&&!view.lock) L.rectangle(view.bounds,{color:"#3B82F6",weight:1.5,dashArray:"6 5",fillColor:"#1D4ED8",fillOpacity:0.06,pane:"markerPane"}).addTo(map);
      layerRef.current=L.layerGroup().addTo(map);
      requestAnimationFrame(()=>{ if(!cancelled) map.invalidateSize(); });
      onResizeRef.current=()=>map.invalidateSize();
      window.addEventListener("resize",onResizeRef.current);
      if(typeof ResizeObserver!=="undefined"&&ref.current){ resizeObsRef.current=new ResizeObserver(()=>map.invalidateSize({animate:false})); resizeObsRef.current.observe(ref.current); }
    })();
    return ()=>{ cancelled=true; if(onResizeRef.current) window.removeEventListener("resize",onResizeRef.current); if(resizeObsRef.current){ resizeObsRef.current.disconnect(); resizeObsRef.current=null; } if(wheelGuardRef.current){ wheelGuardRef.current.el.removeEventListener("wheel",wheelGuardRef.current.fn); wheelGuardRef.current=null; } };
  },[viewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // full-screen expand: resync tiles after the container settles (100ms), Esc exits
  useEffect(()=>{
    // Resync immediately and after layout settles (150ms/350ms) so tiles fill the
    // viewport on expand and collapse with no blank/gray gap; container ResizeObserver below covers later resizes.
    mapRef.current?.invalidateSize({animate:false});
    const t1=setTimeout(()=>{ mapRef.current?.invalidateSize({animate:false}); },150);
    const t2=setTimeout(()=>{ mapRef.current?.invalidateSize({animate:false}); },350);
    const onKey=(e:KeyboardEvent)=>{ if(e.key==="Escape") setIsExpanded(false); };
    window.addEventListener("keydown",onKey);
    return ()=>{ clearTimeout(t1); clearTimeout(t2); window.removeEventListener("keydown",onKey); };
  },[isExpanded]);

  // base-layer switcher (LAYERS panel pill)
  useEffect(()=>{ baseModeRef.current=baseMode; applyBaseMode(baseMode); },[baseMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // redraw pins/route on data or selection change
  useEffect(()=>{
    const L=LRef.current, group=layerRef.current; if(!L||!group) return;
    group.clearLayers();
    // Concentric sonar-pulse beacons (veloz-sonar-pulse in index.css): red SOS x2 rings,
    // emerald/cyan vendors (ring pair only while assigned), amber square-P patrol (ring while active).
    const assignedVendorIds=new Set(sosPins.map((i:any)=>i.assigned_vendor_id).filter(Boolean));
    const sosIcon=L.divIcon({className:"",html:'<div class="veloz-beacon veloz-beacon-sos"><span class="veloz-ring"></span><span class="veloz-ring r2"></span><span class="veloz-core"></span><span class="veloz-badge">SOS</span></div>',iconSize:[44,44],iconAnchor:[22,22]});
    const vendorIconFor=(v:any)=>{ const assigned=assignedVendorIds.has(v.id); const cls=v.vehicle_tier==="commercial"?"veloz-beacon-vendor-cyan":"veloz-beacon-vendor"; return L.divIcon({className:"",html:`<div class="veloz-beacon ${cls}">${assigned?'<span class="veloz-ring"></span><span class="veloz-ring r2"></span>':""}<span class="veloz-core"></span></div>`,iconSize:[44,44],iconAnchor:[22,22]}); };
    const patrolIconFor=(u:any)=>{ const active=["available","assigned","active","on_duty"].includes(String(u.status||"").toLowerCase()); return L.divIcon({className:"",html:`<div class="veloz-beacon veloz-beacon-patrol">${active?'<span class="veloz-ring"></span>':""}<span class="veloz-p">P</span></div>`,iconSize:[44,44],iconAnchor:[22,22]}); };
    if(layers.vendors) vendorPins.forEach((v:any)=>{ L.marker([v.lat,v.lng],{icon:vendorIconFor(v)}).bindPopup(`<b>${v.company_name}</b><br/>Approved vendor · ${v.city||""} ${v.state||""}`).addTo(group); });
    if(layers.patrols) patrolPins.forEach((u:any)=>{ L.marker([(u as any).lat,(u as any).lng],{icon:patrolIconFor(u)}).bindPopup(`<b>${u.name}</b><br/>Patrol unit · ${String(u.status).replaceAll("_"," ")}`).addTo(group); });
    if(layers.sos) sosPins.forEach((i:any)=>{
      const m=L.marker([i.lat,i.lng],{icon:sosIcon}).bindPopup(`<b>${i.driver_name||"Driver"}</b><br/>${i.highway||"SOS location"} ${i.milepost||""}<br/>${i.issue_type?String(i.issue_type).replaceAll("_"," "):"Issue not picked yet"}`).addTo(group);
      m.on("click",()=>onSelect(i));
    });
    // live route line from selected incident to its assigned vendor/patrol
    if(sel&&sel.lat!=null&&layers.sos){
      const v=(vendors||[]).find((x:any)=>x.id===sel.assigned_vendor_id&&x.lat!=null);
      const u=(patrols||[]).find((x:any)=>x.id===sel.assigned_patrol_id&&(x as any).lat!=null);
      const target=v?[v.lat,v.lng]:(u?[(u as any).lat,(u as any).lng]:null);
      if(target) L.polyline([[sel.lat,sel.lng],target],{color:"#60A5FA",weight:3,dashArray:"8 6",pane:"markerPane"}).addTo(group);
    }
  },[incidents,vendors,patrols,sel,layers,viewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const pillTenant=(tenants||[]).find((t:any)=>t.id===hqTenantSelId);
  const activeStateTenants=(tenants||[]).filter((t:any)=>t.tenant_type==="state_master");
  const demoUnassigned=!!(isHqSwitcher&&hqDemoCode&&!activeStateTenants.some((t:any)=>String(t.state_code||"").toUpperCase()===hqDemoCode));
  const pillLabel=isHqSwitcher?(pillTenant?pillTenant.name:hqDemoCode?(STATE_NAMES[hqDemoCode]||hqDemoCode):"All 48 States (HQ)"):String(view.label||"").replace(/ — HQ preview$/,"");
  return <section className={isExpanded?"fixed inset-0 z-50 w-screen h-screen bg-slate-950 flex flex-col overflow-hidden":"rounded-lg overflow-hidden border border-[#0F172A] shadow-sm w-full max-w-full overflow-x-hidden"}>
    <style>{`
      .veloz-sat-darken{filter:brightness(0.76) contrast(1.12)}
      .veloz-trans-pop{filter:saturate(2.1) brightness(1.28) contrast(1.22)}
      .leaflet-container{background:#0B1220;font-family:inherit}
    `}</style>
    <div className={isExpanded?"relative h-full":"relative"}>
      <div ref={ref} style={{height:isExpanded?"100vh":undefined,width:"100%"}} className={isExpanded?"h-full w-full max-w-full z-0":"h-[max(540px,55vh)] w-full max-w-full z-0"}/>
      <div className="absolute left-3 top-1/2 -translate-y-1/2 z-[1000] flex flex-col overflow-hidden rounded-md border border-white/25 bg-[#0F172A]/95 shadow-lg" role="group" aria-label="Map zoom">
        <button type="button" aria-label="Zoom in" onClick={()=>mapRef.current?.zoomIn()} className="w-9 h-9 text-white text-lg font-bold leading-none hover:bg-white/15">+</button>
        <button type="button" aria-label="Zoom out" onClick={()=>mapRef.current?.zoomOut()} className="w-9 h-9 text-white text-lg font-bold leading-none border-t border-white/20 hover:bg-white/15">−</button>
      </div>
      <div className="absolute top-3 left-3 z-[500]">
        {pillOpen?(
          <div className="bg-[#0F172A]/95 text-white rounded-md px-3 py-2 shadow-lg min-w-[210px]">
            <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={()=>setPillOpen(false)} aria-expanded={pillOpen}><span className="text-xs font-extrabold tracking-wide">LIVE OPERATIONS MAP</span><span className="text-[11px] text-sky-300 font-bold">▴</span></button>
            <p className="text-[11px] text-slate-300 pt-0.5">{view.label} · {profile?.role?.replaceAll("_"," ")}</p>
            {isHqSwitcher&&<label className="block pt-1.5"><span className="text-[10px] font-bold tracking-wide text-slate-400">VIEW TENANT</span><select aria-label="View tenant" className="mt-0.5 w-full bg-white/10 border border-white/25 rounded px-1.5 py-1 text-[11px] text-white [color-scheme:dark]" value={hqTenantId} onChange={e=>{setHqTenantId(e.target.value);setPillOpen(false);}}><option value="">All 48 States (HQ)</option>{activeStateTenants.length>0&&<optgroup label="Active State Tenants">{activeStateTenants.map((t:any)=><option key={t.id} value={`tenant:${t.id}`}>{t.name}</option>)}</optgroup>}<optgroup label="All 48 Contiguous States (Demo / Territory Preview)">{STATE_LIST.map((st:any)=><option key={st.code} value={`state:${st.code}`}>{st.name}</option>)}</optgroup></select></label>}
            {isHqSwitcher&&hqTenantId&&<p className="text-[10px] text-slate-400 pt-1">Preview only — your HQ access and the lists below still show every tenant.</p>}
            {demoUnassigned&&<p className="text-[11px] text-amber-300 font-semibold pt-1">Unassigned Territory · <button type="button" className="underline" onClick={()=>{onProvisionState?.(hqDemoCode,STATE_NAMES[hqDemoCode]||hqDemoCode);setPillOpen(false);}}>Provision State</button></p>}
            {view.lock&&<p className="text-[11px] text-sky-300 font-semibold pt-1">State boundary lock on — outside the true state border masked, pins outside hidden.</p>}
            {aidActive&&<p className="text-[11px] text-amber-300 font-semibold">Mutual aid active — partner county units included</p>}
          </div>
        ):isHqSwitcher?(
          <div className="flex flex-col items-start gap-1.5">
            <button type="button" onClick={()=>setPillOpen(true)} aria-expanded={pillOpen} className="bg-[#0F172A]/95 text-white rounded-full pl-3 pr-2.5 py-1.5 shadow-lg flex items-center gap-1.5 hover:bg-[#0F172A]">
              <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse shrink-0"/>
              <span className="text-[11px] font-extrabold tracking-wide whitespace-nowrap">LIVE MAP: {pillLabel} <span className="text-sky-300">▾</span></span>
            </button>
            {demoUnassigned&&<button type="button" onClick={()=>onProvisionState?.(hqDemoCode,STATE_NAMES[hqDemoCode]||hqDemoCode)} className="bg-[#0F172A]/95 text-amber-300 rounded-full px-2.5 py-1 shadow-lg text-[10px] font-bold whitespace-nowrap hover:text-amber-200">Unassigned Territory • Provision State →</button>}
          </div>
        ):(
          <span className="bg-[#0F172A]/95 text-white rounded-full pl-3 pr-2.5 py-1.5 shadow-lg flex items-center gap-1.5" aria-label={`Locked to ${pillLabel}`}>
            <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0"/>
            <span className="text-[11px] font-extrabold tracking-wide whitespace-nowrap">LIVE MAP: {pillLabel}</span>
          </span>
        )}
      </div>
      <div className="absolute top-3 right-3 z-[500] bg-[#0F172A]/95 text-white rounded-md px-3 py-2 text-xs space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <p className="font-bold text-[11px] tracking-wide text-slate-300">LAYERS</p>
          <button type="button" title={isExpanded?"Exit Full Screen":"Expand Full Screen"} aria-label={isExpanded?"Exit Full Screen":"Expand Full Screen"} aria-pressed={isExpanded} onClick={()=>setIsExpanded(v=>!v)} className="text-slate-200 hover:text-white hover:bg-white/15 rounded p-1 -my-1">{isExpanded?<Minimize2 size={15}/>:<Maximize2 size={15}/>}</button>
        </div>
        <div className="flex flex-wrap gap-1 pb-0.5 max-w-[240px]" role="group" aria-label="Map base">
          {([["satellite","Satellite + Interstates"],["dark","Tactical Dark Roads"],["daylight","Daylight Street Map"]] as const).map(([m,label])=>(
            <button key={m} type="button" aria-pressed={baseMode===m} onClick={()=>setBaseMode(m)} className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${baseMode===m?"bg-[#2563EB] text-white":"bg-white/10 text-slate-300 hover:bg-white/20"}`}>{label}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={layers.sos} onChange={e=>setLayers({...layers,sos:e.target.checked})}/><span className="inline-block w-2.5 h-2.5 rounded-full bg-[#EF4444]"/> Active SOS ({sosPins.length})</label>
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={layers.vendors} onChange={e=>setLayers({...layers,vendors:e.target.checked})}/><span className="inline-block w-2.5 h-2.5 rounded-full bg-[#10B981]"/> Approved Vendors ({vendorPins.length})</label>
        <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={layers.patrols} onChange={e=>setLayers({...layers,patrols:e.target.checked})}/><span className="inline-flex w-3.5 h-3.5 rounded-[3px] bg-amber-500 text-[#0F172A] text-[9px] font-extrabold items-center justify-center">P</span> Patrol Units ({patrolPins.length})</label>
        <p className="text-[10px] text-slate-400 pt-0.5">{profile?.role==="county_admin"&&!aidActive?"County scope only — neighbors appear during mutual aid.":"Click a red SOS pin for Incident Details."}</p>
      </div>
      <div className="absolute bottom-3 left-3 z-[500] bg-[#0F172A]/90 text-slate-300 rounded-md px-2.5 py-1.5 text-[11px] pointer-events-none">
        {baseMode==="satellite"?"Imagery, interstates & labels © Esri":baseMode==="dark"?"Tactical Dark © Stadia Maps © OpenStreetMap contributors (Esri fallback)":"Daylight © Stadia Maps © OpenStreetMap contributors (OSM fallback)"}{patrolPins.length===0&&" · No patrol units are pinned yet — a unit pins automatically from its area label when added"}
      </div>
    </div>
  </section>;
}
