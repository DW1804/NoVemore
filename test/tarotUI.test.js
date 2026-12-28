import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false, envFile: false, esbuild: { jsx: 'automatic' },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  plugins: [{
    name: 'local-only-supabase',
    enforce: 'pre',
    load(id) {
      if (id.endsWith('/supabaseClient.js')) return `
        export const supabaseUrl = 'https://project.example';
        export const supabaseAnonKey = 'publishable';
        export const supabase = {
          auth: { getSession: async () => ({ data: { session: { access_token: 'token', user: { id: 'owner' } } } }) },
        };
      `;
    },
  }],
});
after(() => vite.close());
const { default: TarotTab } = await vite.ssrLoadModule('/src/components/TarotTab.jsx');
const { default: data } = await vite.ssrLoadModule('/src/services/DataService.js');
const { supabase } = await vite.ssrLoadModule('/src/lib/supabaseClient.js');
const { requestReading } = await vite.ssrLoadModule('/src/services/TarotService.js');
const input = { question: 'hello', cards: [{ cardId: 0, reversed: true }] };

test('DataService sends authenticated Supabase request and handles malformed and unavailable responses', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ source: 'ai', reading: 'ok', remaining_quota: 1 }));
  const read = () => requestReading(input, data.requestTarot);
  assert.equal((await read()).note, 'Còn 1/3 lượt AI hôm nay');
  const [url, init] = mock.mock.calls[0].arguments;
  assert.equal(String(url), 'https://project.example/functions/v1/tarot-reading');
  assert.equal(init.headers.Authorization, 'Bearer token');
  assert.equal(init.headers.apikey, 'publishable');
  assert.deepEqual(JSON.parse(init.body).cards, [{ card_id: 0, is_reversed: true, position: 'single' }]);
  for (const response of [() => new Response('{'), () => new Response('', { status: 404 }),
    () => { throw Error(); }, () => Response.json({ source: 'offline', remaining_quota: null })]) {
    mock.mock.mockImplementation(response);
    const result = await read();
    assert.equal(result.source, 'offline');
    assert.doesNotMatch(result.note, /Còn/);
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  mock.mock.mockImplementation(() => new Response(new ReadableStream()));
  const pending = read();
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(20000);
  assert.equal((await pending).source, 'offline');
});

test('TarotTab validates, locks retries, saves once per draw on 429 and ignores late unmounted results', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const score = schema.match(/create or replace function public.score_event\(\)[\s\S]*?end \$\$;/)[0];
  const trigger = schema.match(/create trigger tarot_score [^;]+;/)[0];
  await db.exec(`create table couples(id uuid, intimacy_points int, status text);
    create table tarot_sessions(couple_id uuid);
    insert into couples values ('00000000-0000-0000-0000-000000000001', 0, 'active');
    ${score}
    ${trigger}`);
  const points = async () => (await db.query('select intimacy_points from couples')).rows[0].intimacy_points;
  const couple = '00000000-0000-0000-0000-000000000001';
  let saving;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(data, 'getTarotHistory', async () => []);
  const inserts = [];
  supabase.from = table => ({
    insert(row) {
      inserts.push([table, row]);
      saving = db.query('insert into tarot_sessions values ($1)', [row.couple_id]);
      return saving;
    },
  });
  let finish;
  const network = t.mock.method(globalThis, 'fetch', () => new Promise(resolve => {
    finish = () => resolve(new Response('', { status: 429 }));
  }));
  let view;
  await act(async () => {
    view = renderer.create(React.createElement(TarotTab, {
      user: { name: 'An' }, onSession: async session => { await data.addTarotSession(session, couple); return true; },
    }));
  });
  const enter = value => act(() => { view.root.findByType('textarea').props.onChange({ target: { value } }); });
  enter('🌙'.repeat(301));
  const submit = view.root.findByType('form').props.onSubmit;
  act(() => { submit(); });
  assert.equal(view.root.findByProps({ role: 'alert' }).type, 'p');
  enter('hello');
  const draw = async click => act(async () => {
    click();
    click();
    t.mock.timers.tick(2500);
  });
  await draw(view.root.findByType('form').props.onSubmit);
  const redraw = () => view.root.findAllByType('button').find(b => b.children.includes(' Rút lại cùng câu hỏi'));
  assert.equal(redraw().props.disabled, true);
  act(() => { redraw().props.onClick(); });
  await act(async () => finish());
  await act(async () => { await saving; });
  assert.match(JSON.stringify(view.toJSON()), /Còn 0\/3 lượt AI hôm nay — đang hiển thị luận giải Offline/);
  assert.equal(network.mock.calls.length, 1);
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0][0], 'tarot_sessions');
  assert.equal(inserts[0][1].couple_id, couple);
  assert.equal(await points(), 8);
  await draw(redraw().props.onClick);
  await act(async () => finish());
  await act(async () => { await saving; });
  assert.equal(await points(), 16);
  assert.equal(inserts.length, 2);
  await draw(redraw().props.onClick);
  act(() => view.unmount());
  await act(async () => finish());
  await act(async () => { await saving; });
  assert.equal(inserts.length, 2);
});

test('DataService removes only old BYOK settings at startup', () => {
  const entries = new Map([
    ['novemore.v2.settings', JSON.stringify({ geminiApiKey: 'legacy', geminiModel: 'auto', frameId: 'saved', extra: true })],
    ['tarot_sessions', 'history'],
  ]);
  globalThis.window = { localStorage: { getItem: key => entries.get(key), setItem: (k, v) => entries.set(k, v) } };
  try {
    assert.equal(data.getSettings().frameId, 'saved');
    assert.deepEqual(JSON.parse(entries.get('novemore.v2.settings')), { frameId: 'saved', extra: true });
    assert.equal(entries.get('tarot_sessions'), 'history');
  } finally {
    delete globalThis.window;
  }
});
