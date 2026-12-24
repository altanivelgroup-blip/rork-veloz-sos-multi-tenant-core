-- Upgrade 1: public commercial/consumer driver self-signup fields + driver_tier
do $$ declare c text;
begin
  select conname into c from pg_constraint where conrelid='public.profiles'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%super_admin%';
  if c is not null then execute format('alter table public.profiles drop constraint %I', c); end if;
end $$;
alter table public.profiles add constraint profiles_role_check check (role in ('super_admin','state_admin','county_admin','dispatcher','driver','vendor','commercial_driver','consumer_driver'));
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists truck_class text check (truck_class in ('class3_5_dually_hotshot','box_truck','class7_8_semi'));
alter table public.profiles add column if not exists vehicle_type text check (vehicle_type in ('car','suv','light_pickup'));
alter table public.profiles add column if not exists has_trailer_default boolean not null default false;
update public.profiles set full_name = display_name where full_name is null and display_name is not null;

alter table public.incidents add column if not exists driver_tier text check (driver_tier in ('commercial','consumer','gov_patrol'));
alter table public.incidents add column if not exists dispatch_fee_amount numeric(12,2);
alter table public.incidents add column if not exists phone_verified boolean not null default false;

drop policy inc_insert on public.incidents;
create policy inc_insert on public.incidents for insert with check (public.can_see_tenant(tenant_id) and public.cur_role() in ('driver','dispatcher','state_admin','county_admin','super_admin','commercial_driver','consumer_driver'));

-- Upgrade 2: built-in VelozOS native messaging (dispatch offers + incident chat thread)
create table if not exists public.velozos_messages (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  dispatch_id uuid references public.dispatches(id) on delete set null,
  vendor_id uuid references public.vendors(id) on delete set null,
  kind text not null default 'chat' check (kind in ('dispatch_offer','filled_notice','chat','system')),
  channel text not null default 'in_app' check (channel in ('in_app','sms_fallback')),
  sms_status text not null default 'not_attempted' check (sms_status in ('not_attempted','not_connected','pending_provider','sent','failed')),
  recipient_label text,
  sender_profile_id uuid references public.profiles(id) on delete set null,
  sender_label text,
  body text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists velozos_messages_incident_idx on public.velozos_messages(incident_id, created_at);
alter table public.velozos_messages enable row level security;
create policy vm_select on public.velozos_messages for select using (
  public.is_super()
  or exists(select 1 from public.incidents i where i.id=velozos_messages.incident_id and (public.can_see_tenant(i.tenant_id) or i.driver_id=auth.uid() or i.assigned_vendor_id=(select vendor_id from public.profiles where id=auth.uid())))
  or vendor_id = (select vendor_id from public.profiles where id=auth.uid())
);
create policy vm_insert on public.velozos_messages for insert with check (
  public.is_super()
  or exists(select 1 from public.incidents i where i.id=velozos_messages.incident_id and (public.can_see_tenant(i.tenant_id) or i.driver_id=auth.uid() or i.assigned_vendor_id=(select vendor_id from public.profiles where id=auth.uid())))
);
