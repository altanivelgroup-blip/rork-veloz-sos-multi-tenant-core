import { afterAll, beforeAll, expect, test } from "bun:test";
import { createTestDatabase } from "./rls-harness";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
const db = await createTestDatabase({ auth: "supabase", extensions: { pgcrypto } });
const S1="11111111-1111-1111-1111-111111111111", S2="22222222-2222-2222-2222-222222222222";
const A1="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", A2="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", HQ="cccccccc-cccc-cccc-cccc-cccccccccccc";
const T1="dddddddd-dddd-dddd-dddd-dddddddddddd", T2="eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee", TX="ffffffff-ffff-ffff-ffff-ffffffffffff";
beforeAll(async()=>{
  await db.admin(`insert into auth.users(id,email) values ('${A1}','a1@x.test'),('${A2}','a2@x.test'),('${HQ}','hq@x.test')`);
  await db.admin(`insert into public.tenants(id,name,tenant_type,status) values ('${T1}','Texas','state_master','active'),('${T2}','Other State','state_master','active'),('${TX}','Hays','county_sub','active')`);
  await db.admin(`update public.tenants set parent_tenant_id='${T1}' where id='${TX}'`);
  await db.admin(`insert into public.profiles(id,email,role,tenant_id) values ('${A1}','a1@x.test','state_admin','${T1}'),('${A2}','a2@x.test','state_admin','${T2}'),('${HQ}','hq@x.test','super_admin',null)`);
  await db.admin(`insert into public.incidents(tenant_id,driver_name,status) values ('${T1}','Alice','sos_received'),('${T2}','Bob','sos_received'),('${TX}','Carol','sos_received')`);
});
afterAll(()=>db.close());
test("state admin sees own + child county, not other state", async()=>{
  const rows=await db.as({userId:A1},q=>q("select driver_name from public.incidents order by driver_name"));
  expect(rows).toEqual([{driver_name:"Alice"},{driver_name:"Carol"}]);
});
test("other state admin cannot see Texas incidents", async()=>{
  const rows=await db.as({userId:A2},q=>q("select driver_name from public.incidents"));
  expect(rows).toEqual([{driver_name:"Bob"}]);
});
test("signed-out visitor reads no incidents", async()=>{
  expect(await db.as("anon",q=>q("select id from public.incidents"))).toEqual([]);
});
test("HQ sees all", async()=>{
  const rows=await db.as({userId:HQ},q=>q("select count(*)::int as n from public.incidents"));
  expect(rows).toEqual([{n:3}]);
});
test("user cannot change own role to super_admin", async()=>{
  const upd=db.as({userId:A1},q=>q(`update public.profiles set role='super_admin' where id='${A1}'`));
  await expect(upd).rejects.toThrow();
});
test("after_hours_pct over 35 refused on vendor update/insert guard via trigger on update", async()=>{
  await db.admin(`insert into public.vendors(company_name,status,locked_rate_card) values ('TowCo','approved','{"after_hours_pct":10}')`);
  const upd=db.as({userId:HQ},q=>q(`update public.vendors set locked_rate_card='{"after_hours_pct":50}' where company_name='TowCo'`));
  await expect(upd).rejects.toThrow(/35/);
});
