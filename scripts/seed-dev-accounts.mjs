// Seeds the Founder HQ super admin + demo role-switcher accounts (server-only; run via `rork env run`).
// Passwords come from env and are never printed. Idempotent: existing users/tenants are reused.
import { createClient } from "@supabase/supabase-js";
const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Missing SUPABASE env"); process.exit(1); }
const s = createClient(url, key, { auth: { persistSession: false } });

async function ensureUser(email, password, displayName) {
  const { data: created, error } = await s.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: displayName } });
  if (created?.user) return created.user;
  if (error && /already|registered|exists/i.test(error.message)) {
    const { data: list } = await s.auth.admin.listUsers({ perPage: 1000 });
    const found = list?.users?.find(u => u.email === email);
    if (found) return found;
  }
  throw new Error(`Cannot create ${email}: ${error?.message}`);
}
async function ensureTenant(fields) {
  const { data } = await s.from("tenants").select("id").eq("name", fields.name).eq("tenant_type", fields.tenant_type).maybeSingle();
  if (data) return data.id;
  const { data: t, error } = await s.from("tenants").insert(fields).select("id").single();
  if (error) throw new Error(error.message);
  return t.id;
}

const nevadaId = await ensureTenant({ name: "Nevada DOT", tenant_type: "state_master", status: "active", state_code: "NV", billing_type: "flat_statewide", flat_monthly: 2500 });
const clarkId = await ensureTenant({ name: "Clark County", tenant_type: "county_sub", status: "active", label: "county", state_code: "NV", parent_tenant_id: nevadaId, monthly_sub_rate: 400 });
const fleetId = await ensureTenant({ name: "Demo Fleet Carrier", tenant_type: "commercial", status: "active", label: "dispatcher" });

const accounts = [
  { email: "hq@velozos.com", password: process.env.FOUNDER_HQ_PASSWORD, name: "VelozOS Founder", role: "super_admin", tenant_id: null },
  { email: "nevada@velozos.com", password: process.env.DEV_STATE_PASSWORD, name: "Nevada State Admin", role: "state_admin", tenant_id: nevadaId },
  { email: "clark@velozos.com", password: process.env.DEV_COUNTY_PASSWORD, name: "Clark County Admin", role: "county_admin", tenant_id: clarkId },
  { email: "fleet@velozos.com", password: process.env.DEV_FLEET_PASSWORD, name: "Demo Fleet Dispatcher", role: "dispatcher", tenant_id: fleetId },
];
for (const a of accounts) {
  if (!a.password) { console.error(`Missing password env for ${a.email}`); process.exit(1); }
  const u = await ensureUser(a.email, a.password, a.name);
  const { error } = await s.from("profiles").upsert({ id: u.id, email: a.email, display_name: a.name, full_name: a.name, role: a.role, tenant_id: a.tenant_id, email_verified: true });
  if (error) { console.error(`Profile failed for ${a.email}: ${error.message}`); process.exit(1); }
  console.log(`seeded ${a.email} role=${a.role}`);
}
console.log("done");
