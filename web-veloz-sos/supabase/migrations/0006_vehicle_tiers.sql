-- Dual-network vendors: Commercial Class 3-8 vs Light-duty passenger.
alter table public.vendors add column if not exists vehicle_tier text not null default 'commercial' check (vehicle_tier in ('commercial','light_duty','both'));
-- Existing/imported heavy-duty & diesel records are commercial by definition.
update public.vendors set vehicle_tier='commercial'
  where coalesce(service_types,'{}'::text[]) && array['heavy_duty_towing','mobile_diesel_mechanic','flatbed_trailer_towing','commercial_tire','winch_recovery']::text[]
    and vehicle_tier is distinct from 'both';
-- Passenger coordination fee is $45 (was $35 on early guest records).
update public.incidents set dispatch_fee_amount=45 where driver_tier='consumer' and dispatch_fee_amount=35;
