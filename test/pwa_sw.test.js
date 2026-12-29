// Service-worker behaviour tests for public/sw.js (PWA-B).
// The worker source is evaluated against a mocked Cache/Fetch environment,
// with the build-time __NOVEMORE_* tokens injected the same way
// vite.config.js stamps them in dist/sw.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const ORIGIN = 'https://novemore.example';
const OWNER_URL = `${ORIGIN}/__novemore_cache_owner__`;
const raw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

// Allowlist injected like the vite plugin does; includes dirty entries
// that must be filtered out by isCleanAssetPath.
const INJECTED_ASSETS = JSON.stringify([
  '/assets/app.js',
  '/assets/app.css',
  '/assets/../evil.js',
  '/assets/x.js?v=1',
  '/other/y.js',
  '/assets/notjs.txt',
]);
// The mock network serves this body for every URL (incl. /offline.html).
const OFFLINE_BODY = '<html></html>';
const GOOD_HASH = createHash('sha256').update(OFFLINE_BODY).digest('hex');

function stampSrc({ offlineHash = GOOD_HASH } = {}) {
  return raw
    .replace('__NOVEMORE_ASSETS__', INJECTED_ASSETS)
    .replace('__NOVEMORE_OFFLINE_HASH__', offlineHash);
}

const ctMap = {
  '/offline.html': 'text/html',
  '/assets/app.js': 'text/javascript',
  '/assets/app.css': 'text/css',
  '/icons/icon-192.png': 'image/png',
  '/manifest.webmanifest': 'application/manifest+json',
};

const mkHeaders = (ct, cc) => ({
  get: (h) => {
    const k = h.toLowerCase();
    if (k === 'content-type') return ct;
    if (k === 'cache-control') return cc || 'max-age=0';
    return null;
  },
});

const mkNet = (absUrl, ct, { status = 200, cc = null, html = OFFLINE_BODY } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  redirected: false,
  url: absUrl,
  clone() { return this; },
  text: async () => html,
  arrayBuffer: async () => new TextEncoder().encode(html).buffer,
  headers: mkHeaders(ct, cc),
});

const mkCached = (absUrl, ct, body = OFFLINE_BODY) => ({
  ok: true, status: 200, redirected: false, url: absUrl,
  clone() { return this; },
  arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  text: async () => body,
  headers: mkHeaders(ct),
});

// Loads sw.js into a fresh mocked environment; returns the event handlers
// plus the mock state so tests can seed caches and inspect puts/fetches.
function loadSw(src = stampSrc()) {
  const handlers = {};
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (t, f) => { handlers[t] = f; },
    skipWaiting() {},
    clients: { claim() {} },
  };
  const stores = {};
  const opened = new Set(); // cache names caches.open()/has() know about
  const deleted = [];
  const fetchLog = [];
  const puts = [];
  const putFails = []; // substrings: cache.put throws for matching URLs
  let fetchImpl = async () => { throw new Error('offline'); };
  let keysList = [];
  const getStore = (name) => (stores[name] = stores[name] || new Map());
  const absKey = (u) => (u.startsWith(ORIGIN) ? u : new URL(u, ORIGIN).href);
  const caches = {
    has: async (name) => opened.has(name),
    open: async (name) => {
      opened.add(name);
      return {
      match: async (req) => {
        const u = typeof req === 'string' ? req : req.url;
        return getStore(name).get(absKey(u)) || null;
      },
      put: async (req, res) => {
        const u = typeof req === 'string' ? req : req.url;
        if (putFails.some((s) => u.includes(s))) throw new Error(`put fail: ${u}`);
        puts.push(`${name}:${u}`);
        getStore(name).set(absKey(u), res);
      },
      keys: async () => [...getStore(name).keys()].map((u) => ({ url: u })),
      };
    },
    match: async () => null,
    keys: async () => keysList,
    delete: async (n) => { deleted.push(n); opened.delete(n); return true; },
  };
  const prevFetch = globalThis.fetch;
  const prevCaches = globalThis.caches;
  globalThis.fetch = (req, init) => {
    const u = typeof req === 'string' ? req : req.url;
    fetchLog.push(`${u} ${init?.cache || ''}`.trim());
    return fetchImpl(req, init);
  };
  globalThis.caches = caches;
  eval(src); // direct eval: `self`/`caches` resolve to the mocks above
  globalThis.fetch = prevFetch;
  globalThis.caches = prevCaches;

  return {
    handlers, stores, deleted, fetchLog, puts, getStore,
    seedMarker: (name, value) => getStore(name).set(OWNER_URL, { text: async () => value }),
    // Simulate a cache that already exists (empty or not) before install.
    preExisting: (name) => opened.add(name),
    failPut: (substr) => putFails.push(substr),
    setKeys: (names) => { keysList = names; },
    setFetchImpl: (fn) => { fetchImpl = fn; },
    // fetch() inside the SW resolves globalThis.fetch at call time, so the
    // mock must stay installed while handlers run.
    useFetch: (fn) => { fetchImpl = fn; globalThis.fetch = (req, init) => { fetchLog.push(`${typeof req === 'string' ? req : req.url} ${init?.cache || ''}`.trim()); return fetchImpl(req, init); }; },
    restoreFetch: () => { globalThis.fetch = prevFetch; },
  };
}

const DEV_CACHE = 'novemore-v1-dev'; // unreplaced BUILD_TAG -> dev name

const okFetch = async (req) => {
  const u = typeof req === 'string' ? req : req.url;
  const p = new URL(u, ORIGIN).pathname;
  const ct = ctMap[p] || (p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/plain');
  return mkNet(new URL(u, ORIGIN).href, ct);
};

function makeEvent(url, { method = 'GET', mode = 'no-cors', auth = false } = {}) {
  const e = {
    request: {
      method, mode, url,
      headers: { has: (h) => auth && h.toLowerCase() === 'authorization' },
    },
    waitUntil: (p) => { e.__wait = p; },
  };
  e.respondWith = (p) => { e.__promise = p; };
  return e;
}

const runInstall = async (env) => {
  const e = { waitUntil: (p) => { e.__p = p; } };
  env.handlers.install(e);
  return e.__p;
};
const runActivate = async (env) => {
  const e = { waitUntil: (p) => { e.__p = p; } };
  env.handlers.activate(e);
  return e.__p;
};

test('sw: install precaches offline.html + injected assets only, writes marker', async () => {
  const env = loadSw();
  env.useFetch(okFetch);
  await runInstall(env);
  const devPuts = env.puts
    .filter((x) => x.startsWith(`${DEV_CACHE}:`))
    .map((x) => new URL(x.slice(DEV_CACHE.length + 1), ORIGIN).pathname);
  assert.ok(devPuts.includes('/offline.html'));
  assert.ok(devPuts.includes('/assets/app.js'));
  assert.ok(devPuts.includes('/assets/app.css'));
  assert.ok(!devPuts.some((x) => x.includes('evil') || x.includes('?') || x.includes('other') || x.includes('notjs')));
  // install must not fetch /, manifest or icons (no shell scan anymore)
  assert.ok(!env.fetchLog.some((u) => ['/', '/manifest.webmanifest', '/icons/icon-192.png'].includes(new URL(u, ORIGIN).pathname)));
  // ownership marker stored inside the cache
  assert.ok(env.getStore(DEV_CACHE).has(OWNER_URL));
  env.restoreFetch();
});

test('sw: install rejects when any required resource fails', async () => {
  const env = loadSw();
  env.useFetch(async () => { throw new Error('boom'); });
  await assert.rejects(runInstall(env));
  env.restoreFetch();
});

test('sw: install rejects when a single bundle fails', async () => {
  const env = loadSw();
  env.useFetch(async (req) => {
    const u = typeof req === 'string' ? req : req.url;
    if (new URL(u, ORIGIN).pathname === '/assets/app.css') throw new Error('css boom');
    return okFetch(req);
  });
  await assert.rejects(runInstall(env));
  env.restoreFetch();
});

test('sw: install rejects when offline.html hash mismatches (app-shell rewrite)', async () => {
  const env = loadSw(stampSrc({ offlineHash: 'f'.repeat(64) }));
  env.useFetch(okFetch); // still serves a valid 200 text/html body
  await assert.rejects(runInstall(env));
  env.restoreFetch();
});

test('sw: fetch handler — navigate offline falls back only to offline.html', async () => {
  const env = loadSw();
  env.useFetch(async () => { throw new Error('offline'); });
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, mkCached(`${ORIGIN}/offline.html`, 'text/html'));
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.js`, mkCached(`${ORIGIN}/assets/app.js`, 'text/javascript'));

  for (const p of ['/', '/privacy', '/terms', '/index.html']) {
    const e = makeEvent(`${ORIGIN}${p}`, { mode: 'navigate' });
    env.handlers.fetch(e);
    const r = await e.__promise;
    assert.equal(r, env.getStore(DEV_CACHE).get(`${ORIGIN}/offline.html`), p);
  }
  // non-allowlisted route propagates
  let e = makeEvent(`${ORIGIN}/settings`, { mode: 'navigate' });
  env.handlers.fetch(e);
  await assert.rejects(e.__promise);
  // query string never falls back (OAuth callback safety)
  e = makeEvent(`${ORIGIN}/?code=abc`, { mode: 'navigate' });
  env.handlers.fetch(e);
  await assert.rejects(e.__promise);
  // unusable cached offline.html -> static 503, never serve the "/" shell
  const good = env.getStore(DEV_CACHE).get(`${ORIGIN}/offline.html`);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, { ok: false, status: 500, redirected: false, url: `${ORIGIN}/offline.html`, headers: mkHeaders('text/html') });
  e = makeEvent(`${ORIGIN}/`, { mode: 'navigate' });
  env.handlers.fetch(e);
  await assertOffline503(await e.__promise);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, good);
  env.restoreFetch();
});

test('sw: fetch handler — allowlist gating and credential bypass', async () => {
  const env = loadSw();
  env.useFetch(async () => { throw new Error('offline'); });
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, mkCached(`${ORIGIN}/offline.html`, 'text/html'));
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.js`, mkCached(`${ORIGIN}/assets/app.js`, 'text/javascript'));
  env.getStore(DEV_CACHE).delete(`${ORIGIN}/assets/app.css`);

  // cross-origin and non-GET bypass
  let e = makeEvent('https://xyz.supabase.co/rest/v1/t');
  env.handlers.fetch(e);
  assert.equal(e.__promise, undefined);
  e = makeEvent(`${ORIGIN}/api/x`, { method: 'POST' });
  env.handlers.fetch(e);
  assert.equal(e.__promise, undefined);
  // Authorization header bypasses even navigations and assets
  e = makeEvent(`${ORIGIN}/`, { mode: 'navigate', auth: true });
  env.handlers.fetch(e);
  assert.equal(e.__promise, undefined);
  e = makeEvent(`${ORIGIN}/assets/app.js`, { auth: true });
  env.handlers.fetch(e);
  assert.equal(e.__promise, undefined);
  // allowlisted asset served from cache offline
  e = makeEvent(`${ORIGIN}/assets/app.js`);
  env.handlers.fetch(e);
  assert.equal(await e.__promise, env.getStore(DEV_CACHE).get(`${ORIGIN}/assets/app.js`));
  // everything else same-origin -> passthrough, no respondWith
  for (const p of ['/icons/icon-192.png', '/manifest.webmanifest', '/assets/other.js', '/api/data', '/assets/app.js?v=2']) {
    e = makeEvent(`${ORIGIN}${p}`);
    env.handlers.fetch(e);
    assert.equal(e.__promise, undefined, p);
  }
  env.restoreFetch();
});

test('sw: runtime cacheFirst validates before put', async () => {
  const env = loadSw();
  env.getStore(DEV_CACHE).delete(`${ORIGIN}/assets/app.css`);
  // cache miss + good response -> waitUntil put scheduled
  env.useFetch(async () => mkNet(`${ORIGIN}/assets/app.css`, 'text/css'));
  let e = makeEvent(`${ORIGIN}/assets/app.css`);
  env.handlers.fetch(e);
  await e.__promise;
  assert.ok(e.__wait !== undefined);
  // no-store -> no put
  env.useFetch(async () => mkNet(`${ORIGIN}/assets/app.css`, 'text/css', { cc: 'no-store' }));
  e = makeEvent(`${ORIGIN}/assets/app.css`);
  env.handlers.fetch(e);
  await e.__promise;
  assert.equal(e.__wait, undefined);
  // wrong MIME -> no put
  env.useFetch(async () => mkNet(`${ORIGIN}/assets/app.css`, 'text/javascript'));
  e = makeEvent(`${ORIGIN}/assets/app.css`);
  env.handlers.fetch(e);
  await e.__promise;
  assert.equal(e.__wait, undefined);
  env.restoreFetch();
});

test('sw: activate deletes only older OWNED managed caches', async () => {
  const env = loadSw();
  env.seedMarker(DEV_CACHE, DEV_CACHE);
  env.seedMarker('novemore-v1-aaaa', 'novemore-v1-aaaa');
  env.seedMarker('novemore-v1-zzzz', 'novemore-v1-zzzz');
  env.seedMarker('novemore-v2', 'novemore-v2');
  // marker matches the name PATTERN but belongs to another cache -> not ours
  env.seedMarker('novemore-v1-wrongmark', 'novemore-v1-dev');
  // 'novemore-v9-nomarker' intentionally has NO marker -> must survive.
  env.setKeys([
    DEV_CACHE,
    'novemore-v1-aaaa',
    'novemore-v1-zzzz',
    'novemore-v2',
    'novemore-v9-nomarker',
    'novemore-v1-wrongmark',
    'novemore-abc',
    'other-cache',
  ]);
  await runActivate(env);
  const deleted = env.deleted;
  assert.ok(deleted.includes('novemore-v1-aaaa'));
  assert.ok(deleted.includes('novemore-v2'));
  assert.ok(!deleted.includes(DEV_CACHE));
  assert.ok(!deleted.includes('novemore-v1-zzzz')); // newest other build kept
  assert.ok(!deleted.includes('novemore-v9-nomarker'));
  assert.ok(!deleted.includes('novemore-v1-wrongmark'));
  assert.ok(!deleted.includes('novemore-abc'));
  assert.ok(!deleted.includes('other-cache'));
});

test('sw: reinstall with complete valid cache performs ZERO writes', async () => {
  const env = loadSw();
  env.seedMarker(DEV_CACHE, DEV_CACHE);
  const off = mkCached(`${ORIGIN}/offline.html`, 'text/html', OFFLINE_BODY);
  const js = mkCached(`${ORIGIN}/assets/app.js`, 'text/javascript', 'js-body');
  const css = mkCached(`${ORIGIN}/assets/app.css`, 'text/css', 'css-body');
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, off);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.js`, js);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.css`, css);
  env.useFetch(okFetch);
  await runInstall(env); // resolves — cache verified, nothing rewritten
  // zero writes into the existing cache: no put, not even the marker
  assert.equal(env.puts.filter((x) => x.startsWith(`${DEV_CACHE}:`)).length, 0);
  const store = env.getStore(DEV_CACHE);
  assert.equal(store.get(`${ORIGIN}/offline.html`), off);
  assert.equal(store.get(`${ORIGIN}/assets/app.js`), js);
  assert.equal(store.get(`${ORIGIN}/assets/app.css`), css);
  env.restoreFetch();
});

test('sw: reinstall with missing/corrupt entry rejects, bytes unchanged', async () => {
  const env = loadSw();
  env.seedMarker(DEV_CACHE, DEV_CACHE);
  const off = mkCached(`${ORIGIN}/offline.html`, 'text/html', OFFLINE_BODY);
  const js = mkCached(`${ORIGIN}/assets/app.js`, 'text/javascript', 'js-body');
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, off);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.js`, js);
  // app.css deliberately absent -> corrupt cache -> reject, no writes
  env.useFetch(okFetch);
  await assert.rejects(runInstall(env));
  assert.equal(env.puts.filter((x) => x.startsWith(`${DEV_CACHE}:`)).length, 0);
  const store = env.getStore(DEV_CACHE);
  assert.equal(store.get(`${ORIGIN}/offline.html`), off);
  assert.equal(store.get(`${ORIGIN}/assets/app.js`), js);
  assert.ok(!store.has(`${ORIGIN}/assets/app.css`));
  assert.ok(!env.deleted.includes(DEV_CACHE));
  env.restoreFetch();
});

test('sw: fresh-install put failure mid-write deletes only the new cache', async () => {
  const env = loadSw();
  env.failPut('/assets/app.css'); // second precache entry put throws
  env.useFetch(okFetch);
  await assert.rejects(runInstall(env));
  assert.ok(env.deleted.includes(DEV_CACHE)); // created by this install -> cleaned
  env.restoreFetch();

  // marker-put failure: entries written but no marker -> still cleaned
  const env2 = loadSw();
  env2.failPut('__novemore_cache_owner__');
  env2.useFetch(okFetch);
  await assert.rejects(runInstall(env2));
  assert.ok(env2.deleted.includes(DEV_CACHE));
  env2.restoreFetch();
});

test('sw: install refuses foreign-marker and unmarked non-empty caches', async () => {
  // foreign marker value -> collision -> reject, cache untouched
  let env = loadSw();
  env.seedMarker(DEV_CACHE, 'novemore-v1-otherbuild');
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.js`, mkCached(`${ORIGIN}/assets/app.js`, 'text/javascript'));
  env.useFetch(okFetch);
  await assert.rejects(runInstall(env));
  assert.ok(!env.deleted.includes(DEV_CACHE));
  assert.ok(env.getStore(DEV_CACHE).has(`${ORIGIN}/assets/app.js`));
  env.restoreFetch();

  // entries but NO marker -> refuse, never delete someone else's cache
  env = loadSw();
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.js`, mkCached(`${ORIGIN}/assets/app.js`, 'text/javascript'));
  env.useFetch(okFetch);
  await assert.rejects(runInstall(env));
  assert.ok(!env.deleted.includes(DEV_CACHE));
  assert.ok(env.getStore(DEV_CACHE).has(`${ORIGIN}/assets/app.js`));
  env.restoreFetch();
});

test('sw: failed install never deletes a marked (previously good) cache', async () => {
  const env = loadSw();
  env.seedMarker(DEV_CACHE, DEV_CACHE);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, mkCached(`${ORIGIN}/offline.html`, 'text/html'));
  env.useFetch(async () => { throw new Error('offline'); });
  await assert.rejects(runInstall(env));
  assert.ok(!env.deleted.includes(DEV_CACHE));
  assert.ok(env.getStore(DEV_CACHE).has(`${ORIGIN}/offline.html`));
  env.restoreFetch();
});

async function assertOffline503(response) {
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(await response.text(), 'Không thể tải trang. Hãy kết nối mạng và thử lại.');
}

test('sw: missing or unreadable offline page returns static 503 only on network failure', async (t) => {
  const env = loadSw();
  t.after(env.restoreFetch);
  env.useFetch(async () => { throw new Error('offline'); });
  const navigate = () => {
    const event = makeEvent(ORIGIN + '/terms', { mode: 'navigate' });
    env.handlers.fetch(event);
    return event.__promise;
  };
  await assertOffline503(await navigate());
  const url = ORIGIN + '/offline.html';
  const broken = mkCached(url, 'text/html');
  broken.arrayBuffer = async () => { throw new Error('read failed'); };
  env.getStore(DEV_CACHE).set(url, broken);
  await assertOffline503(await navigate());
  const online = mkNet(ORIGIN + '/terms', 'text/html', { status: 502 });
  env.setFetchImpl(async () => online);
  assert.equal(await navigate(), online);
  assert.deepEqual(env.puts, []);
});

test('sw: tampered cached offline.html (app-shell 200) is never served', async () => {
  const env = loadSw(); // stamped with GOOD_HASH = sha256(OFFLINE_BODY)
  env.useFetch(async () => { throw new Error('offline'); });
  // attacker/bug poisoned the cache entry: valid shape, wrong body
  env.getStore(DEV_CACHE).set(
    `${ORIGIN}/offline.html`,
    mkCached(`${ORIGIN}/offline.html`, 'text/html', '<html>app shell rewrite</html>')
  );
  const e = makeEvent(`${ORIGIN}/`, { mode: 'navigate' });
  env.handlers.fetch(e);
  await assertOffline503(await e.__promise);
  // control: the genuine offline.html body IS served
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, mkCached(`${ORIGIN}/offline.html`, 'text/html', OFFLINE_BODY));
  const e2 = makeEvent(`${ORIGIN}/privacy`, { mode: 'navigate' });
  env.handlers.fetch(e2);
  assert.equal(await e2.__promise, env.getStore(DEV_CACHE).get(`${ORIGIN}/offline.html`));
  env.restoreFetch();
});

test('sw: failed reinstall writes ZERO bytes — active cache preserved', async () => {
  const env = loadSw();
  env.seedMarker(DEV_CACHE, DEV_CACHE);
  const goodOffline = mkCached(`${ORIGIN}/offline.html`, 'text/html', OFFLINE_BODY);
  const goodJs = mkCached(`${ORIGIN}/assets/app.js`, 'text/javascript', 'js-v1');
  const goodCss = mkCached(`${ORIGIN}/assets/app.css`, 'text/css', 'css-v1');
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, goodOffline);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.js`, goodJs);
  env.getStore(DEV_CACHE).set(`${ORIGIN}/assets/app.css`, goodCss);
  // Phase-1 failure on the SECOND resource: nothing may be written.
  env.useFetch(async (req) => {
    const u = typeof req === 'string' ? req : req.url;
    if (new URL(u, ORIGIN).pathname === '/assets/app.css') throw new Error('css boom');
    return okFetch(req);
  });
  await assert.rejects(runInstall(env));
  const store = env.getStore(DEV_CACHE);
  // every key AND byte-identical object survives — no old+new mixing
  assert.equal(store.get(`${ORIGIN}/offline.html`), goodOffline);
  assert.equal(store.get(`${ORIGIN}/assets/app.js`), goodJs);
  assert.equal(store.get(`${ORIGIN}/assets/app.css`), goodCss);
  assert.equal(await goodJs.arrayBuffer().then((b) => new TextDecoder().decode(b)), 'js-v1');
  assert.ok(!env.deleted.includes(DEV_CACHE));
  env.restoreFetch();
});

test('sw: pre-existing EMPTY unmarked cache is rejected, never deleted', async () => {
  const env = loadSw();
  env.preExisting(DEV_CACHE); // caches.has() -> true, store stays empty
  env.useFetch(okFetch);
  await assert.rejects(runInstall(env));
  assert.ok(!env.deleted.includes(DEV_CACHE));
  env.restoreFetch();
});

test('sw: fresh-install failure deletes only the cache it created', async () => {
  const env = loadSw();
  env.useFetch(async (req) => {
    const u = typeof req === 'string' ? req : req.url;
    if (new URL(u, ORIGIN).pathname === '/assets/app.css') throw new Error('css boom');
    return okFetch(req);
  });
  await assert.rejects(runInstall(env));
  assert.ok(env.deleted.includes(DEV_CACHE)); // created by this install -> cleaned
  env.restoreFetch();
});

test('sw: navigate bypasses HTTP cache so the offline fallback engages', async () => {
  const env = loadSw();
  // Simulate the browser HTTP cache holding the app shell: a default
  // fetch resolves 200 from cache even "offline", but cache:'no-store'
  // reaches the network and fails — which is what triggers the fallback.
  env.useFetch(async (req, init) => {
    if (init?.cache === 'no-store') throw new Error('offline');
    return mkNet(new URL(req.url, ORIGIN).href, 'text/html', { html: '<html>app shell</html>' });
  });
  env.getStore(DEV_CACHE).set(`${ORIGIN}/offline.html`, mkCached(`${ORIGIN}/offline.html`, 'text/html', OFFLINE_BODY));
  const e = makeEvent(`${ORIGIN}/`, { mode: 'navigate' });
  env.handlers.fetch(e);
  const r = await e.__promise;
  assert.equal(r, env.getStore(DEV_CACHE).get(`${ORIGIN}/offline.html`));
  assert.ok(env.fetchLog.some((l) => l.endsWith('no-store')));
  // OAuth/query navigations still never fall back
  const e2 = makeEvent(`${ORIGIN}/?code=abc`, { mode: 'navigate' });
  env.handlers.fetch(e2);
  await assert.rejects(e2.__promise);
  env.restoreFetch();
});
