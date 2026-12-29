import test from 'node:test';
import assert from 'node:assert/strict';
import { watchCouple } from '../src/services/coupleSync.js';

test('coalesce events, leave on profile change and dispose pending refresh', async t => {
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const handlers = {};
  let calls = 0, departed, removed;
  const channel = {
    on(_, spec, fn) { handlers[spec.table + spec.event] = fn; },
    subscribe(fn) { fn('SUBSCRIBED'); },
  };
  const stop = watchCouple({
    channel: () => channel,
    removeChannel: c => { removed = c; },
  }, 'user', 'pair', () => calls++, cid => { departed = cid; });
  handlers.couplesUPDATE();
  handlers.checklist_itemsINSERT();
  handlers.checklist_itemsUPDATE();
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(calls, 1);
  handlers.profilesUPDATE({ new: { couple_id: null } });
  assert.equal(departed, 'pair');
  handlers.couplesUPDATE();
  stop();
  assert.equal(removed, channel);
  departed = null;
  handlers.profilesUPDATE({ new: { couple_id: null } });
  handlers.checklist_itemsINSERT();
  assert.equal(departed, null);
  window.dispatchEvent(new Event('online'));
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(calls, 1);
});
