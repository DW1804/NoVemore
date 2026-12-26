import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('PGlite quota ACL, RLS, ICT, cap, refund and history across migrations', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const sql = suffix => readFileSync(new URL('../supabase/tarot_ai_quota' + suffix + '.sql', import.meta.url), 'utf8');
  const id = '00000000-0000-0000-0000-000000000001';
  const scalar = async query => (await db.query('select ' + query)).rows[0].value;
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    insert into auth.users values ('${id}');
    create table tarot_sessions(id int); insert into tarot_sessions values (42);
    set timezone = 'Pacific/Honolulu';`);
  await db.exec(sql(''));
  assert.equal(await scalar("relrowsecurity as value from pg_class where oid='tarot_daily_usage'::regclass"), true);
  for (const role of ['anon', 'authenticated', 'service_role']) {
    for (const fn of ['consume_tarot_quota(uuid,integer)', 'refund_tarot_quota(uuid,date)']) {
      assert.equal(await scalar(`has_function_privilege('${role}', '${fn}', 'execute') as value`), role === 'service_role');
    }
    if (role !== 'service_role') assert.equal(await scalar(
      `has_table_privilege('${role}', 'tarot_daily_usage', 'select,insert,update,delete') as value`), false);
  }
  await db.exec('set role service_role');
  const date = await scalar("timezone('Asia/Ho_Chi_Minh', now())::date::text as value");
  const consume = () => scalar(`consume_tarot_quota('${id}') as value`);
  for (const n of [1, 2, 3, 4]) assert.deepEqual(await consume(), {
    allowed: n <= 3, remaining_quota: Math.max(0, 3 - n), usage_date: date,
  });
  await db.query(`select refund_tarot_quota('${id}', '${date}')`);
  assert.equal((await consume()).allowed, true);
  assert.equal((await consume()).allowed, false);
  await db.exec('reset role');
  await db.exec(sql('_down'));
  assert.equal(await scalar("to_regclass('tarot_daily_usage') as value"), null);
  await db.exec(sql(''));
  assert.equal(await scalar('id as value from tarot_sessions'), 42);
});
