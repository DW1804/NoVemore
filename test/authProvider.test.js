import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';

test('simulated SDK cannot unlock by event, stale verification or pending logout', async t => {
  const vite = await createServer({
    configFile: false, envFile: false, esbuild: { jsx: 'automatic' },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{ name: 'mock-auth', enforce: 'pre', load(id) {
      if (id.endsWith('/supabaseClient.js')) return `
        export function newClient() { return globalThis.client; }
        export function detach() {}
      `;
      if (id.endsWith('/DataService.js')) return `
        export default {advanceEpoch: async () => 1, currentEpoch: () => true};
      `;
    }}],
  });
  const { AuthProvider, useAuth } = await vite.ssrLoadModule('/src/contexts/AuthContext.jsx');
  globalThis.window = new EventTarget();
  let current, tree, emit, finish;
  const user = {id:'a'};
  const session = {user,access_token:'fake',expires_at:Date.now()/1000+60};
  const auth = {
    dispose() {},
    onAuthStateChange(fn) {
      emit = fn;
      return {data:{subscription:{unsubscribe(){}}}};
    },
    signInWithPassword: async () => ({data:{session,user}}),
    getUser: async () => ({data:{user}}),
    signOut: () => new Promise(resolve => { finish = resolve; }),
  };
  globalThis.client = {auth};
  t.after(async () => {
    act(() => tree?.unmount());
    delete globalThis.client;
    delete globalThis.window;
    await vite.close();
  });
  function Probe() { current = useAuth(); return null; }
  act(() => { tree = renderer.create(React.createElement(AuthProvider,null,React.createElement(Probe))); });
  await act(async () => current.signInWithEmail());
  assert.equal(current.user.id,'a');
  let logout;
  await act(async () => { logout = current.signOut(); });
  assert.ok(current.pending);
  assert.ok(!current.user);
  for (const event of ['INITIAL_SESSION','SIGNED_IN','TOKEN_REFRESHED']) emit(event,session);
  assert.ok(!current.user);
  await act(async () => { finish({error:null}); await logout; });
  assert.match(current.notice,/Chưa xác nhận/);
  auth.getUser = () => new Promise(resolve => { finish = resolve; });
  let login;
  await act(async () => { login = current.signInWithEmail(); });
  act(() => window.dispatchEvent(new Event('pagehide')));
  await act(async () => { finish({data:{user}}); await assert.rejects(login); });
  assert.ok(!current.user);
});
