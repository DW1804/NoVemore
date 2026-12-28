// draftGuard unit tests: per-form revision clearing, save-token ACK
// binding, pinned-revision snapshots, BFCache pagehide/pageshow behaviour.
import test from 'node:test';
import assert from 'node:assert/strict';

const winHandlers = {};
const docHandlers = {};
const bcSent = [];

globalThis.window = {
  addEventListener: (t, f) => { winHandlers[t] = f; },
  removeEventListener: () => {},
};
globalThis.document = {
  addEventListener: (t, f) => { docHandlers[t] = f; },
  removeEventListener: () => {},
};
globalThis.BroadcastChannel = class {
  constructor() { this.onmessage = null; }
  postMessage(m) { bcSent.push(m); }
  close() {}
};

const {
  initDraftGuard,
  isDraftBlocked,
  noteSaveStart,
  noteSaveEnd,
  disposeDraftGuard,
} = await import('../src/lib/draftGuard.js');

const formA = { isConnected: true };
const formB = { isConnected: true };
formA.closest = () => formA;
formB.closest = () => formB;
const inputIn = (form) => ({ target: { closest: () => form } });
const submitOf = (form) => ({ target: form });
const start = () => noteSaveStart().token;

test('draftGuard: dirty tracking, revision guard and token-bound ACKs', () => {
  initDraftGuard();

  // dirty formA
  docHandlers.input(inputIn(formA));
  assert.equal(isDraftBlocked(), true);

  // submit formA then type again -> revision moves past the pending rev
  docHandlers.submit(submitOf(formA));
  docHandlers.input(inputIn(formA));

  // ACK whose form revision no longer matches must NOT clear
  let tok = start();
  noteSaveEnd(tok, true);
  assert.equal(isDraftBlocked(), true);

  // re-submit captures the new revision; also dirty+submit formB
  docHandlers.submit(submitOf(formA));
  docHandlers.input(inputIn(formB));
  docHandlers.submit(submitOf(formB));

  // one ACK consumes at most ONE pending form -> still blocked
  tok = start();
  noteSaveEnd(tok, true);
  assert.equal(isDraftBlocked(), true);

  // a second, correctly-bound ACK clears the remaining pending form
  tok = start();
  noteSaveEnd(tok, true);
  assert.equal(isDraftBlocked(), false);

  // duplicate ACK with an already-consumed token cannot clear anything
  docHandlers.input(inputIn(formA));
  docHandlers.submit(submitOf(formA));
  const t1 = start();
  noteSaveEnd(t1, true);
  const blockedAfterFirst = isDraftBlocked();
  noteSaveEnd(t1, true); // same token again -> invalid ACK
  assert.equal(isDraftBlocked(), blockedAfterFirst);
  if (isDraftBlocked()) {
    docHandlers.submit(submitOf(formA));
    const t2 = start();
    noteSaveEnd(t2, true);
  }
  assert.equal(isDraftBlocked(), false);

  disposeDraftGuard();
});

test('draftGuard: strict ACK — missing/foreign/duplicate tokens change nothing', () => {
  initDraftGuard();
  const t1 = start();
  const t2 = start();
  assert.equal(isDraftBlocked(), true); // saving = 2

  noteSaveEnd(undefined, true); // missing token -> complete no-op
  assert.equal(isDraftBlocked(), true); // saving still 2

  noteSaveEnd(t1 + 1000, true); // foreign token -> no-op
  assert.equal(isDraftBlocked(), true);

  noteSaveEnd(t1, true); // valid -> saving 1
  assert.equal(isDraftBlocked(), true);

  noteSaveEnd(t1, true); // duplicate ACK -> no second decrement
  assert.equal(isDraftBlocked(), true); // saving still 1

  noteSaveEnd(t2, true); // saving 0, nothing dirty
  assert.equal(isDraftBlocked(), false);
  disposeDraftGuard();
});

test('draftGuard: ACK clears only keys snapshotted at its own save start', () => {
  initDraftGuard();
  docHandlers.input(inputIn(formA));
  docHandlers.submit(submitOf(formA)); // pending A
  const s1 = start();                 // snapshot = {A}
  docHandlers.input(inputIn(formB));
  docHandlers.submit(submitOf(formB)); // pending B (after s1 began)
  const s2 = start();                 // snapshot = {A,B}

  noteSaveEnd(s1, true); // may consume A only — B is outside its snapshot
  assert.equal(isDraftBlocked(), true); // B still dirty/pending
  noteSaveEnd(s2, true); // consumes B
  assert.equal(isDraftBlocked(), false);
  disposeDraftGuard();
});

test('draftGuard: out-of-order ACKs each consume exactly one pending form', () => {
  initDraftGuard();
  docHandlers.input(inputIn(formA));
  docHandlers.submit(submitOf(formA));
  docHandlers.input(inputIn(formB));
  docHandlers.submit(submitOf(formB)); // B is newest
  const s1 = start(); // snap {A,B}
  const s2 = start(); // snap {A,B}

  noteSaveEnd(s2, true); // newest pending cleared; the other remains
  assert.equal(isDraftBlocked(), true);
  noteSaveEnd(s1, true); // clears the remaining one
  assert.equal(isDraftBlocked(), false);
  disposeDraftGuard();
});

test('draftGuard: non-form save (saveKeys=[]) never clears a form draft', () => {
  initDraftGuard();
  docHandlers.input(inputIn(formA));
  docHandlers.submit(submitOf(formA));
  const vote = start(); // e.g. council vote — not bound to any form
  noteSaveEnd(vote, true, []);
  assert.equal(isDraftBlocked(), true); // form A still dirty
  // the form's own save, scoped to its key, does clear it
  const save = start();
  noteSaveEnd(save, true, [formA]);
  assert.equal(isDraftBlocked(), false);
  disposeDraftGuard();
});

test('draftGuard: typing after submit keeps revision mismatch -> no clear', () => {
  initDraftGuard();
  docHandlers.input(inputIn(formA));
  docHandlers.submit(submitOf(formA));
  const save = start();          // pins rev at submit time
  docHandlers.input(inputIn(formA)); // user types again during the save
  noteSaveEnd(save, true, [formA]);
  assert.equal(isDraftBlocked(), true); // post-submit edit survives
  disposeDraftGuard();
});

test('draftGuard: BFCache pagehide/pageshow semantics', () => {
  bcSent.length = 0;
  initDraftGuard();
  // BFCache freeze is not a close -> no 'bye' to peers
  winHandlers.pagehide({ persisted: true });
  assert.ok(!bcSent.some((m) => m.type === 'bye'));
  // real hide/unload -> 'bye' broadcast
  winHandlers.pagehide({ persisted: false });
  assert.ok(bcSent.some((m) => m.type === 'bye' && typeof m.id === 'string'));
  // restore from BFCache -> fresh state broadcast
  winHandlers.pageshow({ persisted: true });
  assert.ok(bcSent.some((m) => m.type === 'state'));
  disposeDraftGuard();
});

test('draftGuard: re-submit same form at same rev — ACK binds to its own sid', () => {
  initDraftGuard();
  docHandlers.input(inputIn(formA));
  docHandlers.submit(submitOf(formA)); // sid1 at rev1
  const s1 = start();                  // snapshot {A:{rev1,sid1}}
  docHandlers.submit(submitOf(formA)); // sid2 at SAME rev1 (no new input)
  const s2 = start();                  // snapshot {A:{rev1,sid2}}

  // Out-of-order ACK of the OLDER save must not consume the newer submit
  noteSaveEnd(s1, true);
  assert.equal(isDraftBlocked(), true); // pending sid2 + saving still 1

  // The NEWER save's ACK clears exactly that pending, once
  noteSaveEnd(s2, true);
  assert.equal(isDraftBlocked(), false);
  noteSaveEnd(s2, true); // duplicate -> no-op
  assert.equal(isDraftBlocked(), false);
  disposeDraftGuard();
});
