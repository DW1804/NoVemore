import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Per-build id baked into dist/sw.js cache name (timestamp + short git sha).
function buildId() {
  let sha = '';
  try {
    sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    sha = process.env.GIT_SHA || '';
  }
  return `${Date.now().toString(36)}${sha ? `-${sha}` : ''}`;
}

const SW_BUILD_ID = buildId();

// Stamps dist/sw.js after bundling. FAILS the build (throws) instead of
// stamping silently when anything is off:
//  - dist/sw.js missing or lacks the __NOVEMORE_BUILD__ token
//  - build id empty/malformed
//  - no hashed /assets/* bundle found in dist/index.html
//  - __NOVEMORE_ASSETS__ token missing, or any __NOVEMORE_* token left over
const swBuildTokenPlugin = {
  name: 'novemore-sw-build-token',
  apply: 'build',
  async writeBundle(options) {
    const outDir = options.dir || resolve('dist');
    const swPath = resolve(outDir, 'sw.js');
    const indexPath = resolve(outDir, 'index.html');

    const src = await readFile(swPath, 'utf8'); // missing file -> build fails
    const occurrences = (text, token) => text.split(token).length - 1;
    // Each token must appear exactly once — a second occurrence hiding in
    // a comment or string would be silently stamped too.
    if (occurrences(src, '__NOVEMORE_BUILD__') !== 1) {
      throw new Error('dist/sw.js must contain __NOVEMORE_BUILD__ exactly once — refusing to stamp');
    }
    if (occurrences(src, '__NOVEMORE_ASSETS__') !== 1) {
      throw new Error('dist/sw.js must contain __NOVEMORE_ASSETS__ exactly once — refusing to stamp');
    }
    if (occurrences(src, '__NOVEMORE_OFFLINE_HASH__') !== 1) {
      throw new Error('dist/sw.js must contain __NOVEMORE_OFFLINE_HASH__ exactly once — refusing to stamp');
    }
    if (!/^[0-9a-z]+(?:-[0-9a-z]+)?$/.test(SW_BUILD_ID)) {
      throw new Error(`Invalid service-worker build id: "${SW_BUILD_ID}"`);
    }

    // SHA-256 of the offline page, verified by the SW at install time.
    const offlineHtml = await readFile(resolve(outDir, 'offline.html'));
    const offlineHash = createHash('sha256').update(offlineHtml).digest('hex');

    // Hashed-asset allowlist comes from the real bundle output, not a
    // runtime regex scan of the shell. Every entry must look like a real
    // Vite bundle: /assets/<name>-<hash>.<ext> with hash >= 8 chars.
    const html = await readFile(indexPath, 'utf8');
    const assets = [
      ...new Set(
        [...html.matchAll(/(?:src|href)="(\/assets\/[^">]+)"/g)].map((m) => m[1]),
      ),
    ];
    const ASSET_RE = /^\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/;
    if (assets.length === 0 || assets.some((a) => !ASSET_RE.test(a))) {
      throw new Error(`No valid hashed /assets/* bundles found in dist/index.html: ${JSON.stringify(assets)}`);
    }

    const out = src
      .split('__NOVEMORE_BUILD__').join(SW_BUILD_ID)
      .split('__NOVEMORE_ASSETS__').join(JSON.stringify(assets))
      .split('__NOVEMORE_OFFLINE_HASH__').join(offlineHash);
    if (out.includes('__NOVEMORE_')) {
      throw new Error('Unreplaced __NOVEMORE_* token remains in dist/sw.js');
    }
    await writeFile(swPath, out);
  },
};

export default defineConfig({
  plugins: [react(), swBuildTokenPlugin],
  server: { port: 5173, open: true },
});
