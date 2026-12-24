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
    dispatch_fee_status = case when t.tenant_type='commercial' then 'not_due' else inc.dispatch_fee_status end
    where id=inc.id;
  insert into public.incident_logs(incident_id, actor, message) values (inc.id, 'Vendor', 'Vendor accepted dispatch and set ETA');
  return inc.id;
end $$;
