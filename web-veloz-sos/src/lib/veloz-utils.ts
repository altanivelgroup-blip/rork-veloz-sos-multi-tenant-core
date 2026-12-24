export const ISSUES = [
  {id:"heavy_duty_towing",label:"Heavy-duty towing"},
  {id:"flatbed_trailer_towing",label:"Flatbed / trailer towing"},
  {id:"mobile_diesel_mechanic",label:"Mobile diesel mechanic"},
  {id:"commercial_tire",label:"Commercial tire"},
  {id:"fuel_delivery",label:"Fuel delivery"},
  {id:"winch_recovery",label:"Winch recovery"},
] as const;
export const PASSENGER_SERVICES = [
  {id:"passenger_flatbed_wheel_lift",label:"Passenger flatbed / wheel-lift"},
  {id:"jump_start_battery",label:"Jump-start & battery"},
  {id:"flat_tire_change",label:"Flat tire change"},
  {id:"lockout_service",label:"Lockout service"},
  {id:"fuel_delivery",label:"Fuel delivery"},
] as const;
export const VEHICLE_TIERS = [
  {id:"commercial",label:"Commercial (Class 3–8)"},
  {id:"light_duty",label:"Light-duty (passenger)"},
  {id:"both",label:"Both networks"},
] as const;
export const COMMERCIAL_SERVICE_IDS = ["heavy_duty_towing","flatbed_trailer_towing","mobile_diesel_mechanic","commercial_tire","winch_recovery"];
export const PASSENGER_SERVICE_IDS = ["passenger_flatbed_wheel_lift","jump_start_battery","flat_tire_change","lockout_service"];
export const DISPATCH_FEES: Record<string,number> = { commercial:150, consumer:45 };
export function vehicleTierOf(v:any){ return ["commercial","light_duty","both"].includes(v?.vehicle_tier)?v.vehicle_tier:"commercial"; }
export function tierLabel(tier:string){ return tier==="light_duty"?"Light-duty (passenger)":tier==="both"?"Both networks":"Commercial (Class 3–8)"; }
export function tierPoolFor(driverTier:string|null|undefined){ return driverTier==="consumer"?["light_duty","both"]:["commercial","both"]; }
export function inferVehicleTier(serviceTypes:string[]){
  const s=serviceTypes||[]; const hasC=s.some(x=>COMMERCIAL_SERVICE_IDS.includes(x)); const hasP=s.some(x=>PASSENGER_SERVICE_IDS.includes(x));
  if(hasC&&hasP) return "both"; if(hasP) return "light_duty"; return "commercial";
}
export function issueLabel(id:string|null|undefined){ return [...ISSUES,...PASSENGER_SERVICES].find(x=>x.id===id)?.label||null; }
export const INCIDENT_FLOW = ["sos_received","vendor_dispatched","en_route","on_scene","cleared"] as const;
export const STATUS_LABEL: Record<string,string> = {sos_received:"SOS received",vendor_dispatched:"Vendor dispatched",en_route:"En route",on_scene:"On scene",cleared:"Cleared"};
export function haversineMiles(aLat:number,aLng:number,bLat:number,bLng:number){ const R=3958.8; const d=Math.PI/180; const p1=aLat*d,p2=bLat*d; const dp=(bLat-aLat)*d, dl=(bLng-aLng)*d; const h=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
export function money(n:any){ const v=Number(n||0); return v.toLocaleString(undefined,{style:"currency",currency:"USD",maximumFractionDigits: v%1?2:0}); }
export function recovery(received:number, cost:number){ if(!cost||cost<=0) return {pct:null, net:received, label:"No state cost set"}; const pct=Math.round((received/cost)*100); const net=received-cost; return {pct, net, label: net<0? `${money(-net)} still to recover` : `${money(net)} surplus`}; }
export function stateCostFor(t:any, activeCounties:number){ if(!t) return 0; if(t.billing_type==="flat_statewide") return Number(t.flat_monthly||0); if(t.billing_type==="base_plus_county") return Number(t.base_monthly||0)+activeCounties*Number(t.per_county_fee_veloz||0); return Number(t.flat_monthly||0); }
export function costRecoveryPercentage(received:number,cost:number){ if(!cost||cost<=0) return null; return Math.round((received/cost)*10000)/100; }
