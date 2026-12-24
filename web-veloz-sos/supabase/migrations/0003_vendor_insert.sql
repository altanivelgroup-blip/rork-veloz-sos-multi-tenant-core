create policy v_insert on public.vendors for insert with check (public.is_super() or public.cur_role() in ('state_admin','county_admin','dispatcher'));
create policy vs_insert_anon on public.vendor_submissions for insert with check (status='pending_review');
