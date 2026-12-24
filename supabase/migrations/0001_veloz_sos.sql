create extension if not exists pgcrypto;

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tenant_type text not null check (tenant_type in ('state_master','county_sub','commercial')),
  parent_tenant_id uuid references public.tenants(id) on delete restrict,
  status text not null default 'invited' check (status in ('invited','active','suspended')),
  label text,
  corridor_bounds jsonb,
  monthly_sub_rate numeric(12,2) not null default 0,
  vesn_overflow_enabled boolean not null default true,
  state_code text,
  billing_type text check (billing_type in ('flat_statewide','base_plus_county')),
  flat_monthly numeric(12,2),
  base_monthly numeric(12,2),
  per_county_fee_veloz numeric(12,2),
  setup_fee numeric(12,2) not null default 0,
  setup_fee_invoiced boolean not null default false,
  payment_terms_days int not null default 30,
  po_number text,
  stripe_customer_id text,
  default_payment_method text,
  card_brand text,
  card_last4 text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  role text not null check (role in ('super_admin','state_admin','county_admin','dispatcher','driver','vendor')),
  tenant_id uuid references public.tenants(id) on delete set null,
  vendor_id uuid,
  patrol_unit_id uuid,
  email_verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(gen_random_bytes(24),'hex'),
  email text not null,
  role text not null,
  tenant_id uuid references public.tenants(id) on delete cascade,
  vendor_id uuid,
  expires_at timestamptz not null default (now()+interval '7 days'),
  accepted_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  vesn_id text unique,
  company_name text not null,
  phone text,
  city text, state text, zip text,
  service_types text[] not null default '{}',
  coverage_radius_miles numeric not null default 50,
  can_tow_attached_trailer boolean not null default false,
  status text not null default 'pending_review' check (status in ('imported','pending_review','approved','suspended')),
  locked_rate_card jsonb,
  coi_expiry date,
  w9_path text, coi_path text,
  auto_liability_1m boolean not null default false,
  general_liability_1m boolean not null default false,
  onhook_cargo_100k boolean,
  sms_consent boolean not null default false,
  sms_opt_out boolean not null default false,
  identity_confirmed boolean not null default false,
  identity_note text,
  lat double precision, lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles add constraint profiles_vendor_fk foreign key (vendor_id) references public.vendors(id) on delete set null;

create table public.vendor_submissions (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors(id) on delete cascade,
  vesn_id text,
  data jsonb not null,
  status text not null default 'pending_review' check (status in ('pending_review','approved','changes_requested','rejected')),
  identity_confirmed boolean not null default false,
  identity_note text,
  hq_note text,
  private_token text not null unique default encode(gen_random_bytes(24),'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.patrol_units (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  status text not null default 'off_duty' check (status in ('on_duty_available','on_duty_assigned','off_duty')),
  area_label text,
  driver_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.profiles add constraint profiles_patrol_fk foreign key (patrol_unit_id) references public.patrol_units(id) on delete set null;

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  client_id text unique,
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  driver_id uuid references public.profiles(id) on delete set null,
  driver_name text, driver_phone text,
  lat double precision, lng double precision, accuracy_m double precision, heading_deg double precision, speed_mps double precision,
  captured_at timestamptz,
  highway text, milepost text, gps_verified boolean not null default true,
  issue_type text check (issue_type in ('heavy_duty_towing','flatbed_trailer_towing','mobile_diesel_mechanic','commercial_tire','fuel_delivery','winch_recovery')),
  has_trailer boolean,
  status text not null default 'sos_received' check (status in ('sos_received','vendor_dispatched','en_route','on_scene','cleared')),
  assigned_vendor_id uuid references public.vendors(id) on delete set null,
  assigned_patrol_id uuid references public.patrol_units(id) on delete set null,
  eta_at timestamptz,
  dispatch_fee_status text not null default 'not_due' check (dispatch_fee_status in ('not_due','processing','paid','failed','refunded','not_charged')),
  stripe_payment_intent_id text,
  cleared_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.incident_logs (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  actor text,
  message text not null,
  created_at timestamptz not null default now()
);

create table public.dispatches (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(24),'hex'),
  round int not null default 1,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '30 minutes'),
  accepted_at timestamptz,
  status text not null default 'offered' check (status in ('offered','accepted','filled','expired','manual')),
  unique(incident_id, vendor_id, round)
);

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  vendor_id uuid references public.vendors(id) on delete set null,
  description text not null,
  amount numeric(12,2) not null check (amount>=0),
  part_photo_path text,
  approval_status text not null default 'not_required' check (approval_status in ('not_required','awaiting_dispatcher','approved','declined')),
  approved_by uuid, approved_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);

create table public.vendor_payments (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  vendor_id uuid references public.vendors(id) on delete set null,
  method text not null,
  amount numeric(12,2) not null check (amount>=0),
  reference text,
  paid_at date,
  recorded_by text not null default 'Recorded by the carrier',
  created_at timestamptz not null default now()
);

create table public.rotation_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  position int not null,
  created_at timestamptz not null default now(),
  unique(tenant_id, vendor_id)
);

create table public.county_payments (
  id uuid primary key default gen_random_uuid(),
  county_tenant_id uuid not null references public.tenants(id) on delete cascade,
  state_tenant_id uuid not null references public.tenants(id) on delete cascade,
  for_month date not null,
  amount numeric(12,2) not null check (amount>=0),
  received_date date not null default current_date,
  reference text,
  recorded_by uuid,
  label text not null default 'Recorded by the state',
  created_at timestamptz not null default now()
);

create table public.mutual_aid_events (
  id uuid primary key default gen_random_uuid(),
  state_tenant_id uuid not null references public.tenants(id) on delete cascade,
  county_tenant_ids uuid[] not null,
  reason text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (array_length(county_tenant_ids,1) >= 2)
);

create table public.mutual_aid_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.mutual_aid_events(id) on delete cascade,
  from_tenant_id uuid not null references public.tenants(id) on delete cascade,
  to_tenant_id uuid not null references public.tenants(id) on delete cascade,
  patrol_unit_id uuid not null references public.patrol_units(id) on delete cascade,
  incident_id uuid references public.incidents(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- helpers
create or replace function public.cur_profile() returns public.profiles language sql stable security definer set search_path=public as $$ select * from public.profiles where id=auth.uid() $$;
create or replace function public.cur_role() returns text language sql stable security definer set search_path=public as $$ select role from public.profiles where id=auth.uid() $$;
create or replace function public.cur_tenant() returns uuid language sql stable security definer set search_path=public as $$ select tenant_id from public.profiles where id=auth.uid() $$;
create or replace function public.is_super() returns boolean language sql stable security definer set search_path=public as $$ select coalesce(public.cur_role()='super_admin',false) $$;
create or replace function public.can_see_tenant(t uuid) returns boolean language sql stable security definer set search_path=public as $$
  select case when public.is_super() then true
    when public.cur_role()='state_admin' then t = public.cur_tenant() or exists(select 1 from public.tenants x where x.id=t and x.parent_tenant_id=public.cur_tenant())
    else t = public.cur_tenant() end $$;
create or replace function public.in_active_aid_with(other_tenant uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.mutual_aid_events e where e.active and e.ends_at>now() and public.cur_tenant() = any(e.county_tenant_ids) and other_tenant = any(e.county_tenant_ids)) $$;

-- profile guards
create or replace function public.guard_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and auth.uid() is not null and not public.is_super() then
    if new.role is distinct from old.role or new.tenant_id is distinct from old.tenant_id or new.vendor_id is distinct from old.vendor_id then
      raise exception 'Only HQ can change role or tenant';
    end if;
  end if;
  return new;
end $$;
create trigger guard_profile_t before update on public.profiles for each row execute function public.guard_profile();

-- vendor rate lock
create or replace function public.guard_vendor() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and auth.uid() is not null and not public.is_super() and new.locked_rate_card is distinct from old.locked_rate_card then
    raise exception 'Locked rate card can only be changed by HQ after a signed submission';
  end if;
  if (new.locked_rate_card->>'after_hours_pct') is not null and (new.locked_rate_card->>'after_hours_pct')::numeric > 35 then
    raise exception 'after_hours_pct cannot exceed 35';
  end if;
  return new;
end $$;
create trigger guard_vendor_t before update on public.vendors for each row execute function public.guard_vendor();

-- tenant veloz fee guard
create or replace function public.guard_tenant() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and auth.uid() is not null and not public.is_super() then
    if new.per_county_fee_veloz is distinct from old.per_county_fee_veloz or new.parent_tenant_id is distinct from old.parent_tenant_id or new.tenant_type is distinct from old.tenant_type then
      raise exception 'Only HQ can change VelozOS county fees, parent tenant or tenant type';
    end if;
  end if;
  return new;
end $$;
create trigger guard_tenant_t before update on public.tenants for each row execute function public.guard_tenant();

-- incident forward only + cleared_at
create or replace function public.guard_incident() returns trigger language plpgsql security definer set search_path=public as $$
declare order_old int; order_new int;
begin
  order_old := array_position(array['sos_received','vendor_dispatched','en_route','on_scene','cleared'], old.status);
  order_new := array_position(array['sos_received','vendor_dispatched','en_route','on_scene','cleared'], new.status);
  if order_new < order_old then raise exception 'Incident status can only move forward'; end if;
  if new.status='cleared' and new.cleared_at is null then new.cleared_at:=now(); end if;
  return new;
end $$;
create trigger guard_incident_t before update on public.incidents for each row execute function public.guard_incident();

-- estimate 500 guard (cumulative)
create or replace function public.guard_estimate() returns trigger language plpgsql security definer set search_path=public as $$
declare total numeric;
begin
  select coalesce(sum(amount),0) into total from public.estimates where incident_id=new.incident_id and id is distinct from new.id and approval_status <> 'declined';
  if total + new.amount > 500 then
    new.approval_status := 'awaiting_dispatcher';
    if new.part_photo_path is null then raise exception 'A part photo is required for estimates over $500'; end if;
  end if;
  return new;
end $$;
create trigger guard_estimate_t before insert or update on public.estimates for each row execute function public.guard_estimate();

-- cleared guard: cannot clear with pending estimate
create or replace function public.guard_clear() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status='cleared' and new.cleared_at is distinct from old.cleared_at or (new.status='cleared' and old.status<>'cleared') then
    if exists(select 1 from public.estimates where incident_id=new.id and approval_status='awaiting_dispatcher') then
      raise exception 'Cannot clear while a repair estimate awaits dispatcher approval';
    end if;
  end if;
  return new;
end $$;
create trigger guard_clear_t before update on public.incidents for each row execute function public.guard_clear();

-- RLS
alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.vendors enable row level security;
alter table public.vendor_submissions enable row level security;
alter table public.patrol_units enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_logs enable row level security;
alter table public.dispatches enable row level security;
alter table public.estimates enable row level security;
alter table public.vendor_payments enable row level security;
alter table public.rotation_entries enable row level security;
alter table public.county_payments enable row level security;
alter table public.mutual_aid_events enable row level security;
alter table public.mutual_aid_requests enable row level security;

create policy t_select on public.tenants for select using (public.can_see_tenant(id));
create policy t_update on public.tenants for update using (public.is_super() or (public.cur_role()='state_admin' and id=public.cur_tenant())) with check (public.is_super() or (public.cur_role()='state_admin' and id=public.cur_tenant()));
create policy t_insert on public.tenants for insert with check (public.is_super());

create policy p_select on public.profiles for select using (id=auth.uid() or public.is_super() or public.can_see_tenant(tenant_id));
create policy p_insert on public.profiles for insert with check (id=auth.uid());
create policy p_update on public.profiles for update using (id=auth.uid() or public.is_super() or (public.can_see_tenant(tenant_id) and public.cur_role() in ('state_admin','county_admin','dispatcher'))) with check (id=auth.uid() or public.is_super() or public.can_see_tenant(tenant_id));

create policy i_select on public.invites for select using (public.is_super() or (public.can_see_tenant(tenant_id) and public.cur_role() in ('state_admin','county_admin','dispatcher')));
create policy i_insert on public.invites for insert with check (public.is_super() or public.can_see_tenant(tenant_id));
create policy i_update on public.invites for update using (public.is_super() or public.can_see_tenant(tenant_id)) with check (public.is_super() or public.can_see_tenant(tenant_id));

create policy v_select on public.vendors for select using (public.is_super() or status='approved' or id = (select vendor_id from public.profiles where id=auth.uid()));
create policy v_update on public.vendors for update using (public.is_super() or id = (select vendor_id from public.profiles where id=auth.uid())) with check (public.is_super() or id = (select vendor_id from public.profiles where id=auth.uid()));

create policy vs_select on public.vendor_submissions for select using (public.is_super());
create policy vs_update on public.vendor_submissions for update using (public.is_super()) with check (public.is_super());

create policy pu_select on public.patrol_units for select using (public.can_see_tenant(tenant_id) or public.in_active_aid_with(tenant_id));
create policy pu_write on public.patrol_units for all using (public.is_super() or public.can_see_tenant(tenant_id)) with check (public.is_super() or public.can_see_tenant(tenant_id));

create policy inc_select on public.incidents for select using (
  public.can_see_tenant(tenant_id) or driver_id=auth.uid()
  or assigned_vendor_id = (select vendor_id from public.profiles where id=auth.uid())
  or (assigned_patrol_id is not null and public.in_active_aid_with(tenant_id) and exists(select 1 from public.mutual_aid_requests r where r.incident_id=incidents.id and r.status='accepted'))
);
create policy inc_insert on public.incidents for insert with check (public.can_see_tenant(tenant_id) and public.cur_role() in ('driver','dispatcher','state_admin','county_admin','super_admin'));
create policy inc_update on public.incidents for update using (public.can_see_tenant(tenant_id) or driver_id=auth.uid() or assigned_vendor_id=(select vendor_id from public.profiles where id=auth.uid())) with check (public.can_see_tenant(tenant_id) or driver_id=auth.uid() or assigned_vendor_id=(select vendor_id from public.profiles where id=auth.uid()));

create policy log_select on public.incident_logs for select using (exists(select 1 from public.incidents i where i.id=incident_logs.incident_id and (public.can_see_tenant(i.tenant_id) or i.driver_id=auth.uid() or i.assigned_vendor_id=(select vendor_id from public.profiles where id=auth.uid()))));
create policy log_insert on public.incident_logs for insert with check (exists(select 1 from public.incidents i where i.id=incident_logs.incident_id and (public.can_see_tenant(i.tenant_id) or i.driver_id=auth.uid())));

create policy d_select on public.dispatches for select using (public.is_super() or exists(select 1 from public.incidents i where i.id=dispatches.incident_id and public.can_see_tenant(i.tenant_id)));
create policy d_write on public.dispatches for all using (public.is_super() or exists(select 1 from public.incidents i where i.id=dispatches.incident_id and public.can_see_tenant(i.tenant_id))) with check (public.is_super() or exists(select 1 from public.incidents i where i.id=dispatches.incident_id and public.can_see_tenant(i.tenant_id)));

create policy e_select on public.estimates for select using (public.is_super() or exists(select 1 from public.incidents i where i.id=estimates.incident_id and (public.can_see_tenant(i.tenant_id) or i.assigned_vendor_id=(select vendor_id from public.profiles where id=auth.uid()))));
create policy e_insert on public.estimates for insert with check (public.is_super() or exists(select 1 from public.incidents i where i.id=estimates.incident_id and public.can_see_tenant(i.tenant_id)));
create policy e_update on public.estimates for update using (public.is_super() or exists(select 1 from public.incidents i where i.id=estimates.incident_id and public.can_see_tenant(i.tenant_id))) with check (public.is_super() or exists(select 1 from public.incidents i where i.id=estimates.incident_id and public.can_see_tenant(i.tenant_id)));

create policy vp_all on public.vendor_payments for all using (public.is_super() or exists(select 1 from public.incidents i where i.id=vendor_payments.incident_id and public.can_see_tenant(i.tenant_id))) with check (public.is_super() or exists(select 1 from public.incidents i where i.id=vendor_payments.incident_id and public.can_see_tenant(i.tenant_id)));

create policy rot_all on public.rotation_entries for all using (public.is_super() or public.can_see_tenant(tenant_id)) with check (public.is_super() or public.can_see_tenant(tenant_id));

create policy cp_select on public.county_payments for select using (public.is_super() or state_tenant_id=public.cur_tenant() or county_tenant_id=public.cur_tenant());
create policy cp_write on public.county_payments for all using (public.is_super() or state_tenant_id=public.cur_tenant()) with check (public.is_super() or state_tenant_id=public.cur_tenant());

create policy ma_select on public.mutual_aid_events for select using (public.is_super() or state_tenant_id=public.cur_tenant() or public.cur_tenant() = any(county_tenant_ids));
create policy ma_write on public.mutual_aid_events for all using (public.is_super() or (public.cur_role()='state_admin' and state_tenant_id=public.cur_tenant())) with check (public.is_super() or (public.cur_role()='state_admin' and state_tenant_id=public.cur_tenant()));

create or replace function public.state_tenant_id_check(eid uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.mutual_aid_events e where e.id=eid and e.state_tenant_id=public.cur_tenant()) $$;
create policy mar_select on public.mutual_aid_requests for select using (public.is_super() or public.can_see_tenant(from_tenant_id) or public.can_see_tenant(to_tenant_id) or state_tenant_id_check(event_id));
create policy mar_write on public.mutual_aid_requests for all using (public.is_super() or public.can_see_tenant(from_tenant_id) or public.can_see_tenant(to_tenant_id)) with check (public.is_super() or public.can_see_tenant(from_tenant_id) or public.can_see_tenant(to_tenant_id));

-- storage buckets (private)
insert into storage.buckets (id,name,public) values ('vendor-docs','vendor-docs',false),('part-photos','part-photos',false) on conflict (id) do nothing;
create policy docs_super_read on storage.objects for select using (bucket_id='vendor-docs' and public.is_super());
create policy photos_read on storage.objects for select using (bucket_id='part-photos' and (public.is_super() or exists(select 1 from public.profiles p where p.id=auth.uid())));
-- uploads happen via server API (service role); no permissive client write on docs

-- atomic dispatch accept by token (used by server API with service role, and safe for anon call)
create or replace function public.accept_dispatch(p_token text, p_eta timestamptz) returns uuid language plpgsql security definer set search_path=public as $$
declare d public.dispatches; inc public.incidents; t public.tenants;
begin
  select * into d from public.dispatches where token=p_token;
  if d is null then raise exception 'Link not found'; end if;
  if d.expires_at < now() then raise exception 'This link has expired'; end if;
  if d.accepted_at is not null then raise exception 'This job is filled'; end if;
  select * into inc from public.incidents where id=d.incident_id for update;
  if inc.status <> 'sos_received' then raise exception 'This job is filled'; end if;
  update public.dispatches set accepted_at=now(), status='accepted' where id=d.id;
  update public.dispatches set status='filled' where incident_id=d.incident_id and id<>d.id and status='offered';
  select * into t from public.tenants where id=inc.tenant_id;
  update public.incidents set assigned_vendor_id=d.vendor_id, eta_at=p_eta, status='vendor_dispatched',
    dispatch_fee_status = case when t.tenant_type='commercial' then 'processing' else inc.dispatch_fee_status end
    where id=inc.id;
  insert into public.incident_logs(incident_id, actor, message) values (inc.id, 'Vendor', 'Vendor accepted dispatch and set ETA');
  return inc.id;
end $$;

create or replace function public.log_incident(p_incident uuid, p_actor text, p_msg text) returns void language plpgsql security definer set search_path=public as $$
begin insert into public.incident_logs(incident_id, actor, message) values (p_incident, p_actor, p_msg); end $$;
