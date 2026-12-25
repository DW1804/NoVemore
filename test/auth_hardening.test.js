import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('PR 6.1 auth_before_user_created hook is fail-closed, least-privilege, and cleanly reversible', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());

  const upSql = readFileSync('supabase/auth_hardening_hook.sql', 'utf8');
  const downSql = readFileSync('supabase/auth_hardening_hook_down.sql', 'utf8');

  assert.doesNotMatch(upSql, /custom_access_token_hook/i);
  assert.doesNotMatch(upSql, /P0001/i);
  assert.doesNotMatch(upSql, /create\s+trigger/i);
  assert.match(upSql, /security\s+invoker/i);
  assert.match(upSql, /set\s+search_path\s*=\s*''/i);

  await db.exec('create role anon; create role authenticated; create role supabase_auth_admin;');
  await db.exec(upSql);
  await db.exec(upSql); // UP idempotent

  const callHook = async (payload) => {
    const res = await db.query('select public.auth_before_user_created($1::jsonb) as out', [
      JSON.stringify(payload),
    ]);
    return res.rows[0].out;
  };

  // Run as supabase_auth_admin
  await db.exec('set role supabase_auth_admin');

  // Allow valid exact lowercase 'google' signup
  assert.deepEqual(
    await callHook({
      metadata: { name: 'before-user-created' },
      user: { email: 'a@example.com', app_metadata: { provider: 'google', providers: ['google'] } },
    }),
    {},
  );
  assert.deepEqual(
    await callHook({
      user: { app_metadata: { provider: 'google' } },
    }),
    {},
  );

  // Reject email signup, casing/whitespace mismatches, missing/null/empty provider, and mixed providers (fail-closed)
  for (const denied of [
    { user: { email: 'a@example.com', app_metadata: { provider: 'email', providers: ['email'] } } },
    { user: { app_metadata: { provider: 'Google', providers: ['google'] } } },
    { user: { app_metadata: { provider: ' google ', providers: ['google'] } } },
    { user: { app_metadata: { provider: 'google ', providers: ['google'] } } },
    { user: { app_metadata: { provider: 'google', providers: ['Google'] } } },
    { user: { app_metadata: { provider: 'google', providers: [' google '] } } },
    { user: { app_metadata: { provider: 'google', providers: ['google\n'] } } },
    { user: { app_metadata: { provider: 'google', providers: ['email', 'google'] } } },
    { user: { app_metadata: { provider: 'google', providers: [] } } },
    ...[null, {}, true, 1, 'google'].map((providers) => ({ user: { app_metadata: { provider: 'google', providers } } })),
    { user: { app_metadata: { provider: 'github', providers: ['github'] } } },
    { user: { app_metadata: {} } },
    { provider: 'google' }, // top-level provider must NOT bypass nested app_metadata check
    {},
  ]) {
    const out = await callHook(denied);
    assert.equal(out.error?.http_code, 403, `Expected 403 for ${JSON.stringify(denied)}`);
    assert.equal(typeof out.error?.message, 'string');
    assert.ok(out.error.message.length > 0);
  }

  // Verify anon/authenticated cannot execute the hook
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`reset role; set role ${role}`);
    await assert.rejects(
      db.query("select public.auth_before_user_created('{}'::jsonb)"),
      { code: '42501' },
    );
  }

  // Verify DOWN cleanly removes function and UP can be re-applied (Tắt -> DOWN -> UP)
  await db.exec('reset role');
  await db.exec(downSql);
  await db.exec(downSql); // DOWN idempotent
  const existsAfterDown = await db.query(
    "select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'auth_before_user_created'",
  );
  assert.equal(existsAfterDown.rows.length, 0);

  await db.exec(upSql);
  const existsAfterUp = await db.query(
    "select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'auth_before_user_created'",
  );
  assert.equal(existsAfterUp.rows.length, 1);
});

test('PR 6.1 AuthScreen removes email signup UI and keeps generic Vietnamese errors', () => {
  const authScreen = readFileSync('src/components/AuthScreen.jsx', 'utf8');
  assert.doesNotMatch(authScreen, /signUpWithEmail/);
  assert.doesNotMatch(authScreen, /isSignUp/);
  assert.doesNotMatch(authScreen, /Đăng ký tài khoản/);
  assert.doesNotMatch(authScreen, /Email này đã được đăng ký/);
  assert.match(authScreen, /signInWithGoogle/);
  assert.match(authScreen, /signInWithEmail/);
  assert.match(authScreen, /href="\/privacy"/);
  assert.match(authScreen, /href="\/terms"/);

  const authContext = readFileSync('src/contexts/AuthContext.jsx', 'utf8');
  assert.doesNotMatch(authContext, /supabase\.auth\.signUp/);
});
