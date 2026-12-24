import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL as string;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
export const supabase = createClient(url, anon, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
export type Role = "super_admin"|"state_admin"|"county_admin"|"dispatcher"|"driver"|"vendor"|"commercial_driver"|"consumer_driver";
export interface Profile { id:string; email:string|null; display_name:string|null; full_name?:string|null; phone?:string|null; truck_class?:string|null; vehicle_type?:string|null; has_trailer_default?:boolean; role:Role; tenant_id:string|null; vendor_id:string|null; patrol_unit_id:string|null; email_verified:boolean }
export interface Tenant { id:string; name:string; tenant_type:string; parent_tenant_id:string|null; status:string; label:string|null; corridor_bounds:any; monthly_sub_rate:number; vesn_overflow_enabled:boolean; state_code:string|null; billing_type:string|null; flat_monthly:number|null; base_monthly:number|null; per_county_fee_veloz:number|null; setup_fee:number; setup_fee_invoiced:boolean; payment_terms_days:number; po_number:string|null; stripe_customer_id:string|null; default_payment_method:string|null; card_brand:string|null; card_last4:string|null }
