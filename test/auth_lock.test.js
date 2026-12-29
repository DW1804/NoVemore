import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedAccount, lockNotice } from '../src/lib/authLock.js';

test('logout denies recovered and refreshed sessions even after server success', () => {
  const a = { id: 'A' };
  assert.equal(allowedAccount(null, null, a), true);
  for (const grant of [null, { epoch: 'old', userId: 'A' }]) {
    assert.equal(allowedAccount('new', grant, a), false);
    assert.equal(lockNotice('new', grant, 'old'), 'pending');
    assert.equal(lockNotice('new', grant, 'new'), 'revoked');
  }
});

test('fresh authentication grants only B and cannot cross a second logout', () => {
  const grant = { epoch: 'one', userId: 'B' };
  assert.equal(allowedAccount('one', grant, { id: 'A' }), false);
  assert.equal(allowedAccount('one', grant, { id: 'B' }), true);
  assert.equal(allowedAccount('two', grant, { id: 'B' }), false);
  assert.equal(allowedAccount('one', grant, null), false);
  assert.equal(lockNotice('one', grant, 'one'), null);
});

test('DataService rejects old login and revocation results across logout epochs', async () => {
  const { createServer } = await import('vite');
  const vite = await createServer({
    configFile: false, envFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const { default: service } = await vite.ssrLoadModule('/src/services/DataService.js');
    const store = new Map();
    globalThis.window = { localStorage: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: key => store.delete(key),
    } };
    service.lockAccount('first');
    service.lockAccount('second');
    service.markRevoked('first');
    assert.equal(service.grantAccount('first', 'A'), false);
    assert.equal(service.authBoundary().revoked, null);
    service.resetAll();
    assert.equal(service.authBoundary().lock, 'second');
    assert.equal(service.grantAccount('second', 'B'), true);
    assert.equal(service.grantAccount('second', 'A'), false);
    assert.deepEqual(service.authBoundary().grant, { epoch: 'second', userId: 'B' });
  } finally {
    delete globalThis.window;
    await vite.close();
  }
});
