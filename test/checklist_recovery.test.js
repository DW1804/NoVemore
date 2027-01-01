import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';
import { createClient } from '@supabase/supabase-js';

const vite = await createServer({
  configFile: false, envFile: false, optimizeDeps: { noDiscovery: true }, esbuild: { jsx: 'automatic' },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  plugins: [{
    name: 'fake-origin', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/App.jsx')) return code + '\nexport { Workspace };';
    },
    load(id) {
      if (id.endsWith('/AuthContext.jsx')) return 'export const useAuth = () => ({}); export const AuthProvider = null;';
      if (id.includes('/src/components/') && id.endsWith('.jsx') && !id.endsWith('/CoupleTab.jsx'))
        return 'export default () => null; export const resolveLegalRoute = () => null;';
      if (id.endsWith('/supabaseClient.js')) return `
        export const supabaseUrl = 'https://test.invalid';
        export const supabaseAnonKey = 'anon';
        export const supabase = globalThis.testClient;
      `;
    },
  }],
});
after(() => vite.close());
let uid, cid, store, posts, authReads, respond, pairStatus;
const client = globalThis.testClient = createClient('https://test.invalid', 'anon', {
  accessToken: async () => 'fake',
  global: { fetch: async url => Response.json(url.includes('/profiles?')
    ? { id: uid, couple_id: cid }
    : { id: cid, partner_a_id: uid, status: pairStatus }) },
});
client.auth = { getSession() {
  authReads++;
  return { data: { session: { user: { id: uid }, access_token: 'private-token' } } };
} };
const { default: service } = await vite.ssrLoadModule('/src/services/DataService.js');
const { default: Tab, useChecklistDraft } = await vite.ssrLoadModule('/src/components/CoupleTab.jsx');
const ok = () => new Response(null, { status: 201 });
const warning = 'Chưa xác nhận được kết quả lưu. Vui lòng kiểm tra danh sách trước khi thêm lại.';
beforeEach(t => {
  if (t.name.startsWith('existing SQL')) return;
  const originalFetch = globalThis.fetch;
  t.after(() => { delete globalThis.window; delete globalThis.document; globalThis.fetch = originalFetch; });
  uid = 'owner';
  cid = 'couple';
  pairStatus = 'active';
  authReads = 0;
  posts = [];
  respond = ok;
  store = new Map();
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  window.localStorage = {
    get length() { return store.size; },
    key: i => [...store.keys()][i],
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: k => store.delete(k),
  };
  globalThis.fetch = async (url, init) => {
    posts.push([url, init.method, JSON.parse(init.body)]);
    return respond();
  };
});
const save = (current = () => true) => service.addChecklistItem('owner', 'couple',
  { title: '  picnic  ', version: 3 }, current);

test('offline, session, membership, storage error, mismatch and cancellation after write: zero POST', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false });
  assert.equal((await save()).state, 'unsent');
  assert.equal(authReads, 0);
  Object.defineProperty(navigator, 'onLine', { value: true });
  uid = 'other';
  assert.equal((await save()).state, 'unsent');
  uid = 'owner';
  cid = 'other';
  assert.equal((await save()).state, 'unsent');
  cid = 'couple';
  pairStatus = 'dissolved';
  await assert.rejects(service.recoverChecklist(uid, cid));
  assert.equal((await save()).state, 'unsent');
  pairStatus = 'active';
  const storage = window.localStorage;
  const put = storage.setItem;
  storage.setItem = () => { throw Error('quota'); };
  assert.equal((await save()).state, 'unsent');
  storage.setItem = k => store.set(k, '{}');
  assert.equal((await save()).state, 'unsent');
  store.clear();
  let changed = false;
  storage.setItem = (k, v) => { put(k, v); changed = true; };
  storage.removeItem = () => { throw Error(); };
  assert.equal((await save(() => !changed)).state, 'unsent');
  assert.ok(changed);
  assert.deepEqual(await service.recoverChecklist(uid, cid), []);
  assert.equal(posts.length, 0);
});

for (const fault of ['TimeoutError', 'AbortError', '503', 'lost ACK']) {
  test(fault + ': one SDK POST, reload and duplicate tab read only', async () => {
    const rows = [];
    respond = () => {
      if (fault === '503') return new Response(null, { status: 503 });
      if (fault === 'lost ACK') rows.push(posts[0][2]);
      throw new DOMException('transport', fault);
    };
    const result = await save();
    assert.equal(result.state, 'unknown');
    assert.ok(authReads > 0);
    assert.doesNotMatch([...store.values()].join(), /private-token/);
    for (let i = 0; i < 2; i++)
      assert.deepEqual(await service.recoverChecklist(uid, cid), [result.snapshot]);
    assert.equal(posts.length, 1);
    assert.match(posts[0][0], /\/rest\/v1\/checklist_items/);
    assert.deepEqual(posts[0].slice(1), ['POST', { title: 'picnic', created_by: uid, couple_id: cid }]);
    assert.equal(rows.length, fault === 'lost ACK' ? 1 : 0);
    uid = 'other';
    assert.deepEqual(await service.recoverChecklist(uid, cid), []);
  });
}

async function mount(t, reload = () => {}) {
  const state = { notices: [] };
  function Harness({ id }) {
    const composer = state.form = useChecklistDraft(uid, id, reload, m => state.notices.push(m), id);
    return React.createElement(Tab, { composer, user: { couple: { id } }, checklist: [], intimacy: { points: 0 } });
  }
  await act(async () => { state.ui = renderer.create(React.createElement(Harness, { id: cid }), {
    createNodeMock: node => ({ focus: () => { state.focus = node.props['aria-label']; } }),
  }); });
  state.switch = id => act(async () => state.ui.update(React.createElement(Harness, { id })));
  t.after(() => { act(() => state.ui.unmount()); });
  return state;
}

test('rapid submit locks, late ACK preserves same-text edit, intentional duplicates, cleanup failure', async t => {
  let reloads = 0;
  const s = await mount(t, async () => { reloads++; return false; });
  act(() => s.form.edit('picnic'));
  respond = () => { s.form.edit(''); s.form.edit('picnic'); return ok(); };
  await act(async () => { await Promise.all([s.form.submit(), s.form.submit()]); });
  assert.equal(posts.length, 1);
  assert.equal(s.form.title, 'picnic');
  assert.equal(store.size, 0);
  respond = ok;
  window.localStorage.removeItem = () => { throw Error(); };
  await act(() => s.form.submit());
  assert.equal(posts.length, 2);
  assert.equal(s.form.title, '');
  assert.equal(reloads, 2);
  assert.equal(s.notices.length, 2);
  assert.equal(s.form.unresolved.length, 0);
  assert.deepEqual(await service.recoverChecklist(uid, cid), []);
});

test('unknown, restored risk confirmation, re-entry, retry snapshot and isolated cleanup', async t => {
  respond = () => { throw Error('lost'); };
  const a = await mount(t);
  act(() => a.form.edit('picnic'));
  await act(() => a.form.submit());
  const b = await mount(t);
  assert.equal(b.form.title, 'picnic');
  assert.equal(b.ui.root.findByProps({ role: 'alert' }).children[0], warning);
  window.confirm = () => false;
  await act(() => b.form.submit());
  assert.equal(b.focus, 'Hoạt động mới');
  assert.equal(posts.length, 1);
  const put = window.localStorage.setItem;
  window.confirm = () => true;
  window.localStorage.setItem = () => { throw Error('quota'); };
  await act(() => b.form.submit());
  assert.equal(posts.length, 1);
  assert.match(b.form.message, /Chưa gửi/);
  assert.equal(b.form.title, 'picnic');
  window.localStorage.setItem = put;
  window.confirm = () => { void b.form.submit(); return true; };
  await act(() => b.form.submit());
  assert.equal(posts.length, 2);
  assert.equal(new Set(b.form.unresolved.map(x => x.id)).size, 2);
  assert.equal(new Set(b.form.unresolved.map(x => x.flow)).size, 2);
  respond = ok;
  await act(() => b.form.submit());
  assert.equal(posts.length, 3);
  assert.equal((await service.recoverChecklist(uid, cid)).length, 2);
});

test('late ACK cannot notify or refresh the next couple', async t => {
  let release, started;
  const sent = new Promise(resolve => { started = resolve; });
  respond = () => new Promise(resolve => { release = resolve; started(); });
  let reloads = 0;
  const s = await mount(t, () => reloads++);
  act(() => s.form.edit('picnic'));
  let waiting;
  await act(async () => { waiting = s.form.submit(); await sent; });
  cid = 'next';
  await s.switch(cid);
  act(() => s.form.edit('picnic'));
  await act(async () => { release(ok()); await waiting; });
  assert.equal(s.form.title, 'picnic');
  assert.deepEqual(s.notices, []);
  assert.equal(reloads, 0);
  assert.equal(store.size, 0);
});

test('two workspace subscriptions, online, focus and independent 15s polling only read', async t => {
  const { Workspace } = await vite.ssrLoadModule('/src/App.jsx');
  const handlers = [], polls = [], reads = [];
  t.mock.method(globalThis, 'setInterval', (fn, ms) => { if (ms === 15000) polls.push(fn); });
  t.mock.method(client, 'channel', () => ({
    on(_, spec, fn) {
      if (spec.table === 'checklist_items' && spec.event === 'INSERT') handlers.push(fn);
    },
    subscribe() {},
  }));
  t.mock.method(client, 'removeChannel', () => {});
  t.mock.method(service, 'snapshot', async id => {
    reads.push(id);
    return { user: { id, onboarded: true, status: 'partner', couple: { id: cid } },
      checklist: [], intimacy: { points: 0 } };
  });
  const ui = [];
  for (uid of ['owner', 'partner']) {
    await act(async () => { ui.push(renderer.create(React.createElement(Workspace, { id: uid }))); });
  }
  const browser = window, doc = document;
  t.after(() => {
    globalThis.window = browser;
    globalThis.document = doc;
    act(() => ui.forEach(tree => tree.unmount()));
    delete globalThis.window;
    delete globalThis.document;
  });
  assert.equal(handlers.length, 2);
  assert.equal(polls.length, 2);
  const check = async (fire, delay = 0) => {
    reads.length = 0;
    await act(async () => { fire(); await new Promise(resolve => setTimeout(resolve, delay)); });
    assert.deepEqual(reads.sort(), ['owner', 'partner']);
    assert.equal(posts.length, 0);
  };
  await check(() => handlers.forEach(fn => fn()), 200);
  await check(() => polls.forEach(fn => fn()));
  await check(() => window.dispatchEvent(new Event('focus')));
  await check(() => window.dispatchEvent(new Event('online')), 200);
});

test('existing SQL task_score applies +5/-5 with independent identical titles', async () => {
  const { readFileSync } = await import('node:fs');
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  try {
    const sql = readFileSync('supabase/schema.sql', 'utf8');
    await db.exec(`
      create table couples(id uuid, status text, intimacy_points integer);
      create table checklist_items(id int, couple_id uuid, title text, is_completed boolean);
      insert into couples values ('00000000-0000-0000-0000-000000000001','active',0);
      insert into checklist_items select n,id,'picnic',false from couples,generate_series(1,2) n;
    ` + sql.slice(sql.indexOf('create or replace function public.score_event()'),
      sql.indexOf('drop trigger if exists tarot_score')));
    for (const expected of [5, 0]) {
      await db.exec('update checklist_items set is_completed=not is_completed where id=1');
      assert.equal((await db.query('select intimacy_points from couples')).rows[0].intimacy_points, expected);
    }
  } finally { await db.close(); }
});

test('edit after pending readback cancels dispatch, keeps replacement draft and no ambiguity', async t => {
  const s = await mount(t);
  act(() => s.form.edit('picnic'));
  const get = window.localStorage.getItem;
  let changed = false;
  window.localStorage.getItem = key => {
    const result = get(key);
    if (!changed && result) {
      changed = true;
      s.form.edit('replacement');
    }
    return result;
  };
  await act(() => s.form.submit());
  assert.equal(posts.length, 0);
  assert.equal(s.form.title, 'replacement');
  assert.match(s.form.message, /Chưa gửi/);
  assert.deepEqual(await service.recoverChecklist(uid, cid), []);
  assert.equal(store.size, 0);
});

test('403 RLS rejection preserves draft without an ambiguous retry or reload', async t => {
  const s = await mount(t, () => assert.fail('unexpected reload'));
  respond = () => Response.json({ code: '42501', message: 'row-level security' }, { status: 403 });
  act(() => s.form.edit('picnic'));
  await act(() => s.form.submit());
  assert.equal(posts.length, 1);
  assert.equal(s.form.title, 'picnic');
  assert.match(s.form.message, /từ chối/);
  assert.equal(s.form.unresolved.length, 0);
  assert.equal(store.size, 0);
  assert.deepEqual(s.notices, []);
});

test('closing the unresolved warning returns focus to the activity input', async t => {
  const s = await mount(t);
  respond = () => new Response(null, { status: 503 });
  act(() => s.form.edit('picnic'));
  await act(() => s.form.submit());
  const dismiss = s.ui.root.findAllByType('button').find(node => node.children[0] === 'Đã kiểm tra');
  act(() => dismiss.props.onClick());
  assert.equal(s.focus, 'Hoạt động mới');
  assert.equal(s.form.title, 'picnic');
  assert.equal(posts.length, 1);
});

function storageEvent(key) {
  window.dispatchEvent(Object.assign(new Event('storage'), { key }));
}

test('already-open tabs share warnings, preserve edits and require consent without auto POST', async t => {
  const a = await mount(t);
  const b = await mount(t);
  act(() => { a.form.edit('picnic'); b.form.edit('other draft'); });
  respond = () => { throw Error('lost ACK'); };
  await act(() => a.form.submit());
  const marker = [...store.keys()].find(k => k.endsWith('.sent'));
  act(() => storageEvent(marker));
  assert.equal(b.ui.root.findByProps({ role: 'alert' }).children[0], warning);
  assert.equal(b.form.title, 'other draft');
  assert.equal(posts.length, 1);
  let confirms = 0;
  window.confirm = () => { confirms++; return false; };
  await act(() => b.form.submit());
  assert.equal(confirms, 1);
  assert.equal(posts.length, 1);
  window.confirm = () => { confirms++; return true; };
  respond = ok;
  await act(() => b.form.submit());
  assert.equal(confirms, 2);
  assert.equal(posts.length, 2);
  assert.equal(a.form.title, 'picnic');
  act(() => { a.form.dismiss(a.form.unresolved[0]); storageEvent(marker); });
  assert.deepEqual(b.form.unresolved, []);
});

test('missed storage event, unreadable pending before and after consent block all additional POSTs', async t => {
  const b = await mount(t);
  act(() => b.form.edit('keep'));
  respond = () => { throw Error('lost ACK'); };
  await save();
  const get = window.localStorage.getItem;
  const failRead = key => {
    if (store.has(key) && key.endsWith('.sent')) throw Error('denied');
    return get(key);
  };
  window.localStorage.getItem = failRead;
  await act(() => b.form.submit());
  assert.match(b.form.message, /Không thể đọc/);
  assert.equal(posts.length, 1);
  window.localStorage.getItem = get;
  let confirmed = false;
  window.confirm = () => { confirmed = true; window.localStorage.getItem = failRead; return true; };
  await act(() => b.form.submit());
  assert.ok(confirmed);
  assert.equal(posts.length, 1);
  assert.equal(b.form.title, 'keep');
  assert.match(b.form.message, /Không thể đọc/);
  assert.equal(store.size, 2);
});

test('new pending during confirmation invalidates consent and other scopes stay isolated', async t => {
  const b = await mount(t);
  act(() => b.form.edit('keep'));
  respond = () => { throw Error('lost ACK'); };
  const { snapshot } = await save();
  const [key] = store.keys();
  const copy = (user, couple) => {
    const id = crypto.randomUUID();
    const next = key.replace(uid, user).replace(cid, couple).replace(snapshot.id, id);
    store.set(next, JSON.stringify({ ...snapshot, user_id: user, couple_id: couple, id }));
    store.set(next + '.sent', id);
    storageEvent(next + '.sent');
  };
  act(() => { copy('stranger', cid); copy(uid, 'other'); });
  assert.deepEqual(b.form.unresolved, []);
  window.confirm = () => { copy(uid, cid); return true; };
  await act(() => b.form.submit());
  assert.equal(posts.length, 1);
  assert.equal(b.form.unresolved.length, 2);
  assert.equal(b.form.title, 'keep');
  assert.match(b.form.message, /Chưa gửi/);
  cid = 'new';
  await b.switch(cid);
  act(() => storageEvent(key));
  assert.equal(b.form.title, '');
  assert.deepEqual(b.form.unresolved, []);
});
