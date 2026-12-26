import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { TAROT_CARDS } from '../src/data/tarot.js';

const vite = await createServer({ configFile: false, envFile: false, server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
after(() => vite.close());
const { createHandler } = await vite.ssrLoadModule('/supabase/functions/tarot-reading/handler.ts');
const origin = 'https://preview.example';
const card = { card_id: 0, is_reversed: true };
const input = { question: '  hello  ', cards: [card], user_id: 'fake' };
const usage_date = '2026-12-25';

function setup(options = {}) {
  const calls = [];
  const handler = createHandler({
    env: name => ({ ALLOWED_ORIGINS: origin, GEMINI_API_KEY: 'mock', ...options.env })[name],
    getUser: async token => token === 'valid' ? 'verified' : null,
    rpc: async (name, args) => {
      calls.push([name, args]);
      if (name === 'refund_tarot_quota') return options.refund?.() ?? { error: null };
      return { data: { allowed: !options.full, remaining_quota: 2, usage_date } };
    },
    fetch: async (_, init) => {
      calls.push(['ai', JSON.parse(init.body)]);
      return options.ai ? options.ai() :
        Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] });
    },
  });
  const send = (body = input, headers = {}, method = 'POST') => handler(new Request('https://example.test', {
    method, headers: { Origin: origin, Authorization: 'Bearer valid', ...headers },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  }));
  return { send, calls };
}

test('exact CORS, preflight, JWT and missing configuration reject before consumption', async () => {
  for (const config of ['', '*', origin + ',*', origin + '/', origin + ',bad', 'https://other.example']) {
    const { send, calls } = setup({ env: { ALLOWED_ORIGINS: config } });
    const response = await send();
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(calls, []);
  }
  const { send, calls } = setup({ env: { GEMINI_API_KEY: '' } });
  const preflight = await send(input, {}, 'OPTIONS');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('vary'), 'Origin');
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  for (const Authorization of ['', 'Bearer wrong']) assert.equal((await send(input, { Authorization })).status, 401);
  assert.equal((await send()).status, 503);
  assert.deepEqual(calls, []);
});

test('invalid bodies never reach quota or AI', async () => {
  const { send, calls } = setup();
  for (const value of [null, [], ...[123, '  ', '🌙'.repeat(301), ' '.repeat(9000) + 'x'].map(question => ({ ...input, question })),
    ...[[null], [card, card, card], [card, card], [{ ...card, is_reversed: 1 }],
      ...[-1, 22, 1.5, '2'].map(card_id => [{ ...card, card_id }])].map(cards => ({ ...input, cards }))]) {
    assert.equal((await send(value)).status, 400);
  }
  assert.deepEqual(calls, []);
});

test('verified identity, Unicode limit, separate instructions and correct reversed meaning', async () => {
  const { send, calls } = setup();
  const question = '🌙'.repeat(300);
  const response = await send({ ...input, question: ' ' + question });
  assert.deepEqual(await response.json(), { source: 'ai', reading: 'ok', remaining_quota: 2 });
  assert.deepEqual(calls[0], ['consume_tarot_quota', { p_user_id: 'verified' }]);
  const body = calls[1][1];
  assert.equal(body.contents[0].parts[0].text, question);
  assert.ok(body.systemInstruction.parts[0].text.includes(TAROT_CARDS[0].loveRev));
  assert.ok(!JSON.stringify(body.systemInstruction).includes(question));
  assert.equal(calls.length, 2);
});

test('quota blocks AI', async () => {
  const { send, calls } = setup({ full: true });
  assert.equal((await send()).status, 429);
  assert.equal(calls.length, 1);
});

test('upstream failure refunds once, including returned and thrown RPC errors', async t => {
  const log = t.mock.method(console, 'error', () => {});
  for (const refund of [undefined, () => ({ error: 'mock' }), () => { throw Error('hello'); }]) {
    const { send, calls } = setup({ refund, ai: () => refund ? new Response('', { status: 503 }) : new Response('{') });
    assert.deepEqual(await (await send()).json(), { source: 'offline', remaining_quota: null });
    assert.equal(calls.length, 3);
    assert.deepEqual(calls[2], ['refund_tarot_quota', { p_user_id: 'verified', p_usage_date: usage_date }]);
  }
  assert.equal(log.mock.calls.length, 2);
  for (const call of log.mock.calls) assert.deepEqual(call.arguments, [{ user_id: 'verified', usage_date, error: 'refund_failed' }]);
});

test('15s deadline includes stalled response body', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { send, calls } = setup({ ai: () => new Response(new ReadableStream()) });
  const pending = send();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 2);
  t.mock.timers.tick(15000);
  assert.equal((await (await pending).json()).source, 'offline');
  assert.equal(calls[2][0], 'refund_tarot_quota');
});
