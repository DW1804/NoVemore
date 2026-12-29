/*
 * NoVemore service worker (PWA-B).
 *
 * Cache safety: the cache contains ONLY the build-time allowlist of hashed
 * /assets/* bundles injected by vite.config.js plus the standalone
 * /offline.html page. API data, JWTs, Authorization-bearing requests,
 * OAuth flows, app HTML shells and user content are excluded by design —
 * every cross-origin request (*.supabase.co, Google, Gemini, etc.) and
 * every non-allowlisted same-origin request passes through untouched.
 * Only GET requests are handled at all.
 *
 * The "/" app shell is NEVER cached or served: serving it offline would
 * boot the app and expose novemore.v2.* localStorage data.
 *
 * Update is fully passive: no skipWaiting, no clients.claim(), no reload.
 * The new worker activates only after every controlled tab is closed;
 * pages opened afterwards are controlled automatically.
 */
// The build token below is replaced by vite.config.js at build time with a
// per-build id (base36 timestamp + short git sha). The dev check looks for
// "NOVEMORE" inside the unreplaced token (the plugin replaces every literal
// occurrence, so the token text itself must never be used for detection).
const BUILD_TAG = '__NOVEMORE_BUILD__';
const CACHE_NAME = BUILD_TAG.includes('NOVEMORE')
  ? 'novemore-v1-dev'
  : `novemore-v1-${BUILD_TAG}`;
// Build-time allowlist of hashed /assets/* URLs injected by vite.config.js.
// Unreplaced token (dev) parses to null -> install refuses to run.
const BUILD_ASSETS_JSON = '__NOVEMORE_ASSETS__';
const BUILD_ASSETS = (() => {
  try {
    const v = JSON.parse(BUILD_ASSETS_JSON);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
})();
// SHA-256 of dist/offline.html injected by vite.config.js. The precached
// offline page is hash-verified at install so a rewritten app shell
// served with HTTP 200 cannot slip into the cache. Unreplaced token
// (dev) contains "NOVEMORE" -> null -> check skipped.
const OFFLINE_HASH_TOKEN = '__NOVEMORE_OFFLINE_HASH__';
const EXPECTED_OFFLINE_HASH = OFFLINE_HASH_TOKEN.includes('NOVEMORE')
  ? null
  : OFFLINE_HASH_TOKEN;

// Only clean /assets/* bundle paths are accepted from the injected list.
function isCleanAssetPath(path) {
  return (
    typeof path === 'string' &&
    path.startsWith('/assets/') &&
    /\.(js|css)$/.test(path) &&
    !path.includes('..') &&
    !path.includes('?') &&
    new URL(path, self.location.origin).pathname === path
  );
}
const ASSET_URLS = (BUILD_ASSETS || []).filter(isCleanAssetPath);
const ASSET_SET = new Set(ASSET_URLS);
// Precached set = offline page + every hashed bundle; ALL are required —
// any precache failure rejects install so the old SW keeps controlling.
const PRECACHE_URLS = [...new Set(['/offline.html', ...ASSET_URLS])];
// Routes allowed to fall back to the offline page when offline.
const FALLBACK_PATHS = new Set(['/', '/index.html', '/privacy', '/terms']);
// Ownership marker stored inside every cache this scheme creates; activate
// deletes only caches that carry a valid marker (proof of ownership).
const OWNER_URL = new URL('/__novemore_cache_owner__', self.location.origin).href;
const MANAGED_CACHE_RE = /^novemore-v\d+(-[0-9a-z-]+)?$/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      if (ASSET_URLS.length === 0) {
        // No build allowlist -> nothing safe to precache; refuse install.
        throw new Error('Build asset allowlist unavailable');
      }
      // caches.has() BEFORE open tells whether this cache name already
      // exists — caches.open() would create it silently, making a
      // pre-existing (even empty) unmarked cache indistinguishable from a
      // fresh one.
      const existed =
        typeof caches.has === 'function' ? await caches.has(CACHE_NAME) : false;
      const cache = await caches.open(CACHE_NAME);
      // Same-name cache guard: a cache that already carries OUR ownership
      // marker is a reinstall of the same build — content is immutable
      // (hashed URLs + pinned offline hash), so below we VERIFY the
      // existing entries and skip writing entirely when all are valid.
      // A cache with a FOREIGN marker, any unmarked entries, or a
      // pre-existing unmarked cache (even empty) is never touched: install
      // fails instead of deleting or mixing into someone else's data.
      let freshInstall = false;
      let reinstall = false;
      try {
        const marker = await cache.match(OWNER_URL);
        if (marker) {
          if ((await marker.text()) !== CACHE_NAME) {
            throw new Error('Cache name collision: foreign ownership marker');
          }
          reinstall = true;
        } else {
          const existing = await cache.keys();
          if (existing.length > 0) {
            throw new Error(`Refusing to reuse unmarked cache: ${CACHE_NAME}`);
          }
          if (existed) {
            throw new Error(`Refusing pre-existing unmarked cache: ${CACHE_NAME}`);
          }
          freshInstall = true; // caches.open() created this cache just now
        }
        // Phase 1: fetch + validate EVERY precache URL without writing —
        // a failure here leaves the cache byte-for-byte untouched.
        const fetched = await Promise.all(PRECACHE_URLS.map(fetchPrecached));
        if (fetched.some((r) => !r)) {
          throw new Error('Required precache resource failed');
        }
        if (reinstall) {
          // Reinstall of the SAME build id: content is immutable, so a
          // complete valid cache is reused with ZERO writes (a mid-put
          // failure could otherwise mix old+new bytes). Every entry must
          // verify — a missing/corrupt entry means the cache is damaged,
          // so reject and let the previous worker keep controlling rather
          // than write into a cache we do not fully own the contents of.
          for (const url of PRECACHE_URLS) {
            const existing = await cache.match(url);
            if (
              !(await usableOfflineCached(
                existing,
                new URL(url, self.location.origin)
              ))
            ) {
              throw new Error(`Existing cache entry failed verification: ${url}`);
            }
          }
          return; // cache already complete + marked -> nothing to write
        }
        // Phase 2: only when everything validated, write all entries and
        // the ownership marker LAST.
        await Promise.all(PRECACHE_URLS.map((url, i) => cache.put(url, fetched[i])));
        await cache.put(
          OWNER_URL,
          new Response(CACHE_NAME, { headers: { 'content-type': 'text/plain' } })
        );
        // Intentionally no skipWaiting(): update is passive, user-driven.
      } catch (err) {
        // Delete ONLY a cache this install created from scratch and that
        // still carries no marker. Reinstalls of marked caches, foreign
        // caches and pre-existing unmarked caches are never deleted.
        if (freshInstall) {
          try {
            const partial = await caches.open(CACHE_NAME);
            if (!(await partial.match(OWNER_URL))) await caches.delete(CACHE_NAME);
          } catch {
            // Best-effort cleanup only.
          }
        }
        throw err;
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      // Only delete caches that PROVE ownership via the marker written at
      // install. Caches merely matching the name pattern but lacking a
      // valid marker (foreign or pre-marker leftovers) are left untouched.
      const owned = [];
      for (const name of names) {
        if (!MANAGED_CACHE_RE.test(name)) continue;
        try {
          const c = await caches.open(name);
          const marker = await c.match(OWNER_URL);
          // Ownership requires the marker VALUE to equal this cache's own
          // name — a marker copied from another build does not count.
          if (marker && (await marker.text()) === name) owned.push(name);
        } catch {
          // Unreadable cache -> cannot prove ownership -> keep it.
        }
      }
      const parseName = (name) => {
        const m = /^novemore-v(\d+)(?:-([0-9a-z-]+))?$/.exec(name);
        if (!m) return null;
        const suffix = m[2] || '';
        const tsPart = suffix.split('-')[0];
        const ts = tsPart && tsPart !== 'dev' ? parseInt(tsPart, 36) : -1;
        return { name, major: Number(m[1]), ts: Number.isNaN(ts) ? -1 : ts };
      };
      // Build id = base36 timestamp + git sha is unique per build; sort by
      // timestamp (major as tie-break). Rollback safety: keep current +
      // previous build only. Caches belonging to a DIFFERENT still-active
      // or waiting worker cannot be distinguished here — accepted limit,
      // documented: worst case an older cache survives one extra cycle.
      const byRecency = (a, b) => a.ts - b.ts || a.major - b.major;
      const others = owned
        .filter((n) => n !== CACHE_NAME)
        .map(parseName)
        .filter(Boolean)
        .sort(byRecency);
      const keep = new Set([CACHE_NAME]);
      if (others.length) keep.add(others[others.length - 1].name);
      await Promise.all(
        owned.filter((n) => !keep.has(n)).map((n) => caches.delete(n))
      );
    })
    // No clients.claim(): update is passive — the new worker activates
    // after all controlled tabs close; later page loads are controlled
    // automatically. First-install pages are controlled on next load.
  );
});

// Whitelist of content types allowed into the cache, per resource kind.
// Exact MIME matches only — no substring checks.
function contentTypeAllowed(url, contentType) {
  const p = url.pathname;
  if (p === '/offline.html') return contentType === 'text/html';
  if (p === '/manifest.webmanifest') return contentType === 'application/manifest+json';
  if (p.startsWith('/icons/')) return contentType.startsWith('image/');
  if (p.endsWith('.js')) {
    return contentType === 'text/javascript' || contentType === 'application/javascript';
  }
  if (p.endsWith('.css')) return contentType === 'text/css';
  return false;
}

function contentTypeOf(response) {
  return (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
}

function isCacheableResponse(response) {
  const cc = (response.headers.get('cache-control') || '').toLowerCase();
  return !cc.includes('no-store') && !cc.includes('private');
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// A cached entry is served only when it is a clean, unredirected 200 for
// exactly the requested URL, with cacheable headers and the exact MIME
// type expected for that resource kind.
function isUsableCached(response, url) {
  return (
    !!response &&
    response.ok &&
    response.status === 200 &&
    !response.redirected &&
    response.url === url.href &&
    isCacheableResponse(response) &&
    contentTypeAllowed(url, contentTypeOf(response))
  );
}

// Read-time verification for the offline page: the cached copy must ALSO
// hash-match the build artifact, so a poisoned cache entry (e.g. app-shell
// HTML stored under /offline.html with a valid 200/text/html shape) is
// never served as the fallback. Dev (EXPECTED null) skips the check.
async function usableOfflineCached(response, url) {
  if (!isUsableCached(response, url)) return false;
  if (url.pathname === '/offline.html' && EXPECTED_OFFLINE_HASH) {
    const hex = await sha256Hex(await response.clone().arrayBuffer());
    return hex === EXPECTED_OFFLINE_HASH;
  }
  return true;
}

// Phase-1 fetch + validation for one precache URL. Returns the Response
// (body unconsumed — hash checks read a clone) or null on any failure.
// Nothing is written to the cache here.
async function fetchPrecached(url) {
  try {
    const expected = new URL(url, self.location.origin).href;
    const response = await fetch(url, { credentials: 'omit', redirect: 'error' });
    if (
      response.status !== 200 ||
      response.redirected ||
      response.url !== expected ||
      !isCacheableResponse(response)
    ) {
      return null;
    }
    if (!contentTypeAllowed(new URL(url, self.location.origin), contentTypeOf(response))) {
      return null;
    }
    // The offline page must hash-match the build artifact — a 200 response
    // serving rewritten app-shell HTML is rejected here.
    if (url === '/offline.html' && EXPECTED_OFFLINE_HASH) {
      const hex = await sha256Hex(await response.clone().arrayBuffer());
      if (hex !== EXPECTED_OFFLINE_HASH) return null;
    }
    return response;
  } catch {
    return null;
  }
}

async function networkFirstNavigation(request) {
  try {
    // cache:'no-store' bypasses the browser HTTP cache: a navigate request
    // otherwise resolves from disk cache with HTTP 200 even when truly
    // offline, and the /offline.html fallback would never engage.
    return await fetch(request, { cache: 'no-store' });
  } catch (err) {
    const url = new URL(request.url);
    // Only known app routes may fall back offline, and never for URLs
    // carrying a query string (e.g. OAuth /?code=... callbacks).
    if (url.search !== '' || !FALLBACK_PATHS.has(url.pathname)) throw err;
    try {
      // Never fall back to the app shell or unverified cached bytes.
      const cache = await caches.open(CACHE_NAME);
      const offline = await cache.match('/offline.html');
      if (await usableOfflineCached(offline, new URL('/offline.html', self.location.origin))) {
        return offline;
      }
    } catch {
      // Cache access and verification can fail even after a successful install.
    }
    return new Response('Không thể tải trang. Hãy kết nối mạng và thử lại.', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
}

// Runtime cache-first, restricted to the exact build allowlist. Only
// hashed bundles reach this — anything else is a passthrough upstream.
async function cacheFirst(request, event) {
  const url = new URL(request.url);
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (isUsableCached(cached, url)) return cached;
  // Static assets are public — never send cookies/credentials, and a
  // redirect is a failure (never cache a redirected response).
  const response = await fetch(request, { credentials: 'omit', redirect: 'error' });
  if (
    response.status === 200 &&
    !response.redirected &&
    response.url === url.href &&
    isCacheableResponse(response) &&
    contentTypeAllowed(url, contentTypeOf(response))
  ) {
    // Persist the write via waitUntil so it completes even if the page
    // navigates away right after the response is delivered.
    event.waitUntil(cache.put(request, response.clone()));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Cross-origin (Supabase REST/Auth/Realtime/Edge, Google, Gemini, ...)
  // and non-http(s) schemes (chrome-extension:, data:, blob:, ...) pass through.
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Credentialed requests are never intercepted — not even navigations.
  if (request.headers.has('authorization')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Runtime caching applies ONLY to exact allowlisted bundle paths with
  // no query string. Every other same-origin GET (icons, manifest, app
  // data fetches, ...) passes through untouched — no respondWith.
  if (url.search === '' && ASSET_SET.has(url.pathname)) {
    event.respondWith(cacheFirst(request, event));
  }
});
