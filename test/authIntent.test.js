import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, readEpoch, acceptOnce, matches, logoutReceipt } from '../src/lib/authIntent.js';
import { callback } from '../src/lib/googlePopup.js';

const live = () => true;
const locks = { request: async (_, options, fn) => {
  assert.equal(options.mode, 'exclusive');
  return fn();
} };

test('concurrent simulated lock grants order epochs and reject stale logout', async () => {
  const store = { getItem() { return this.raw ?? null; }, setItem(_, v) { this.raw = v; } };
  const next = () => advance(locks, () => store, live);
  assert.deepEqual(await Promise.all([next(), next()]), [1, 2]);
  await assert.rejects(advance(locks, () => store, () => readEpoch(store) === 1));
  assert.equal(readEpoch(store), 2);
});

test('missing locks, storage denial, corruption, extra fields and silent write failure', async () => {
  assert.throws(() => advance(undefined, null, live));
  await assert.rejects(advance(locks, () => { throw Error(); }, live));
  for (const raw of ['{', '{"schemaVersion":1,"epoch":1,"extra":true}', null])
    await assert.rejects(advance(locks, () => ({getItem: () => raw, setItem() {}}), live));
});

test('exact popup and intent, concurrent duplicate consumed once', async () => {
  const source = {};
  const event = { source, origin: 'https://qa', data: { type: 'oauth-code', intent: 'a', code: 'a'.repeat(36) } };
  const accept = acceptOnce(source, event.origin, 'a', live);
  for (const patch of [{source:{}}, {origin:'https://other'}, {data:{...event.data,intent:'b'}}])
    assert.equal(accept({...event, ...patch}), null);
  assert.equal(acceptOnce(source, event.origin, 'a', () => false)(event), null);
  assert.deepEqual(await Promise.all([event,event].map(async e => accept(e))), [event.data.code,null]);
});

test('lost opener scrubs URL without messaging', () => {
  let path;
  callback({location:{search:'?intent=a&code=b'}, history:{replaceState:(_,__,p)=>{path=p;}}, document:{body:{}}});
  assert.equal(path,'/');
});

test('stale verification and identity mismatch never pass', () => {
  const s = {user:{id:'a'},access_token:'fake',expires_at:Date.now()/1000+60};
  assert.ok(matches(s,s.user,true));
  assert.ok(!matches(s,s.user,false));
  assert.ok(!matches(s,{id:'b'},true));
});

test('simulated logout receipt rejects pending, wrong session, scope and stale transaction', () => {
  const base = 'https://qa';
  const url = base + '/auth/v1/logout?scope=local';
  const req = new Request(url,{method:'POST',headers:{Authorization:'Bearer fake'}});
  const res = {url,status:204};
  assert.ok(logoutReceipt(req,res,base,'fake',true));
  for (const [response,token,current] of [[{},'fake',true],[res,'other',true],[res,'fake',false],
      [{url:url.replace('local','global'),status:204},'fake',true]])
    assert.ok(!logoutReceipt(req,response,base,token,current));
});
