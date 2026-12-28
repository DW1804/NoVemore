// Cross-tab draft/saving notice guard (PWA-B).
//
// Purpose: let the PWA "Có phiên bản mới" notice reflect whether any tab
// has unsent input or an in-flight save, so the user knows to save work
// before closing tabs (updates activate only when all tabs are closed —
// there is no forced reload to protect against).
//
// Signals:
// - dirty: per-FORM tracking with a revision counter. A capture-phase
//   'input' event bumps the revision of the closest ancestor <form> of the
//   edited control (fallback key "document" for formless inputs). A
//   successful App-level save clears ONLY the submitted form's flag, and
//   only if its revision is unchanged since submit — typing after submit
//   keeps the form dirty.
// - saving: App Workspace run() actions in flight (noteSaveStart/noteSaveEnd)
//   plus CouncilTab refresh() actions, which call the same helpers.
// - remote: same blocked signal from other tabs via BroadcastChannel
//   'novemore-draft'. A remote entry is removed ONLY by a 'bye' message
//   (pagehide/unload — NOT sent on BFCache freeze) or a fresh 'state'
//   reporting clean. There is NO
//   timeout expiry on purpose: a throttled-but-open tab may still hold
//   unsaved work, so silence must keep blocking (fail-safe direction).
//   Known trade-off: a crashed tab that never sent 'bye' can keep the
//   notice visible until the user closes that tab — accepted.
// - pageshow(persisted): a tab restored from BFCache re-broadcasts its
//   state — it may have been dirty before being frozen.
// - If BroadcastChannel is unavailable we cannot see other tabs; local
//   dirty/saving still blocks. Remote state is simply unknown (known limit).
//
// Everything degrades safely: no BroadcastChannel / no DOM → local-only.

const CHANNEL_NAME = 'novemore-draft';
const SUBMIT_WINDOW_MS = 15000;
const FALLBACK_KEY = 'document';

let channel = null;
let selfId = null;
const dirtyForms = new Map(); // <form> element or FALLBACK_KEY -> revision
let saving = 0;
let saveSeq = 0;
let submitSeq = 0; // monotonic id distinguishing rapid re-submits of one form
const activeSaves = new Set(); // in-flight save tokens from noteSaveStart
const saveSnapshots = new Map(); // token -> Map(key -> {rev, sid}) at save start
const pendingSubmits = new Map(); // key -> { rev, at, sid } (per-form)
const remotes = new Map(); // id -> { dirty, saving }
const listeners = new Set();
let initialized = false;

function hasLocalDirty() {
  for (const key of dirtyForms.keys()) {
    if (key === FALLBACK_KEY || key.isConnected) return true;
  }
  return false;
}

function remoteBlocked() {
  for (const r of remotes.values()) {
    if (r.dirty || r.saving > 0) return true;
  }
  return false;
}

export function isDraftBlocked() {
  return hasLocalDirty() || saving > 0 || remoteBlocked();
}

function emit() {
  const blocked = isDraftBlocked();
  listeners.forEach((fn) => {
    try { fn(blocked); } catch { /* listener errors must not break the guard */ }
  });
}

function ownState() {
  // Remote tabs only need to know whether this tab is blocked — element
  // references cannot cross BroadcastChannel anyway.
  return { dirty: hasLocalDirty(), saving };
}

function broadcast() {
  if (channel) {
    try {
      channel.postMessage({ type: 'state', id: selfId, ...ownState() });
    } catch { /* channel may be closed */ }
  }
  emit();
}

// Exported so save call sites (App.run, CouncilTab.refresh and the form
// components feeding them) derive the SAME key the guard uses for a
// submitted <form> element (or FALLBACK_KEY for formless inputs).
export function formKeyFor(el) {
  const form = el && typeof el.closest === 'function' ? el.closest('form') : null;
  return form || FALLBACK_KEY;
}

function onInput(event) {
  const key = formKeyFor(event.target);
  const rev = (dirtyForms.get(key) || 0) + 1;
  dirtyForms.set(key, rev);
  // Only the transition into dirty changes the blocked state — later
  // keystrokes in the same form stay silent.
  if (rev === 1) broadcast();
}

function onSubmit(event) {
  // A submit usually precedes an App run() save; remember WHICH form and
  // its current revision so a successful save clears the flag only if the
  // user has not typed again since submitting. Per-form entries: a second
  // form's submit must not overwrite the first one's pending record.
  const key = formKeyFor(event.target);
  // sid distinguishes rapid re-submits of the SAME form at the same rev:
  // without it a second submit would overwrite the pending record and an
  // earlier save's ACK could consume the newer submit's flag.
  pendingSubmits.set(key, {
    rev: dirtyForms.get(key) || 0,
    at: Date.now(),
    sid: ++submitSeq,
  });
}

function onMessage(event) {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'query') {
    try { channel.postMessage({ type: 'state', id: selfId, ...ownState() }); } catch { /* noop */ }
    return;
  }
  if (data.type === 'bye' && typeof data.id === 'string') {
    if (remotes.delete(data.id)) emit();
    return;
  }
  if (data.type === 'state' && typeof data.id === 'string') {
    remotes.set(data.id, {
      dirty: !!data.dirty,
      saving: Number(data.saving) || 0,
    });
    emit();
  }
}

function onPageHide(event) {
  // BFCache freeze (persisted) is NOT a close: the tab keeps its draft and
  // may return via pageshow — do not tell peers we are gone.
  if (event.persisted) return;
  if (channel) {
    try { channel.postMessage({ type: 'bye', id: selfId }); } catch { /* noop */ }
  }
}

function onPageShow(event) {
  // BFCache restore: this tab may have been frozen while dirty — re-broadcast
  // so peers see fresh state instead of a stale 'bye'-less silence.
  if (event.persisted) broadcast();
}

// Idempotent: safe to call from OfflineBanner on mount.
export function initDraftGuard() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  selfId =
    (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = onMessage;
      channel.postMessage({ type: 'query' });
    } catch {
      channel = null;
    }
  }

  document.addEventListener('input', onInput, true);
  document.addEventListener('submit', onSubmit, true);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('unload', onPageHide);
  window.addEventListener('pageshow', onPageShow);
  // Ask peers once more shortly after init in case 'query' raced a listener.
  setTimeout(() => {
    if (channel) {
      try { channel.postMessage({ type: 'query' }); } catch { /* noop */ }
    }
  }, 500);
}

export function subscribeDraftGuard(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Tear down all listeners/channel state — call on component unmount.
export function disposeDraftGuard() {
  if (!initialized || typeof window === 'undefined') return;
  initialized = false;
  document.removeEventListener('input', onInput, true);
  document.removeEventListener('submit', onSubmit, true);
  window.removeEventListener('pagehide', onPageHide);
  window.removeEventListener('unload', onPageHide);
  window.removeEventListener('pageshow', onPageShow);
  if (channel) {
    try { channel.close(); } catch { /* noop */ }
    channel = null;
  }
  remotes.clear();
  dirtyForms.clear();
  pendingSubmits.clear();
  activeSaves.clear();
  saveSnapshots.clear();
  saving = 0;
  listeners.clear();
}

// Called by App Workspace run() / CouncilTab refresh() around every save.
// Returns { token, snapshot }: token MUST go back to noteSaveEnd, and the
// snapshot pins {rev, sid} of every pendingSubmit key at save start.
// The matching ACK may clear a pending entry only while the pending
// record is still the SAME submit (sid) at the SAME revision and the
// live form revision is unchanged — typing after submit, or a re-submit
// during the save, keeps it dirty.
export function noteSaveStart() {
  const token = ++saveSeq;
  activeSaves.add(token);
  const snapshot = new Map();
  for (const [key, sub] of pendingSubmits) {
    snapshot.set(key, { rev: sub.rev, sid: sub.sid });
  }
  saveSnapshots.set(token, snapshot);
  saving += 1;
  broadcast();
  return { token, snapshot };
}

// allowedKeys (optional) restricts which pendingSubmit keys this ACK may
// consume; when omitted the snapshot taken at noteSaveStart is used.
// Callers pass saveKeys=[] for actions not bound to a submitted form —
// such ACKs never clear any form's dirty flag.
export function noteSaveEnd(token, success, allowedKeys) {
  // Strict ACK: a missing, unknown or already-consumed token is a no-op —
  // it must NOT decrement saving nor clear any pending submit.
  if (token === undefined || !activeSaves.has(token)) return;
  activeSaves.delete(token);
  const snapshot = saveSnapshots.get(token) || new Map();
  saveSnapshots.delete(token);
  saving = Math.max(0, saving - 1);
  // Only a successful, correctly-bound save clears dirty — and only for
  // the newest submitted form whose pinned revision is unchanged.
  if (success) {
    const now = Date.now();
    const allowed =
      allowedKeys != null ? new Set(allowedKeys) : new Set(snapshot.keys());
    // One save ACK consumes at most ONE pending submit — the newest one
    // whose key is in scope AND whose revision still matches the pin.
    let best = null;
    for (const [key, sub] of pendingSubmits) {
      if (now - sub.at > SUBMIT_WINDOW_MS) {
        pendingSubmits.delete(key);
        continue;
      }
      if (!allowed.has(key)) continue;
      const pin = snapshot.get(key);
      // The pending record must be the SAME submit this save snapshotted
      // (sid) at the SAME revision — a re-submit during the save replaced
      // the record, so this ACK belongs to the older submit and must not
      // consume the newer one's flag.
      if (
        pin === undefined ||
        sub.sid !== pin.sid ||
        sub.rev !== pin.rev ||
        (dirtyForms.get(key) || 0) !== pin.rev
      ) {
        continue;
      }
      if (!best || sub.at > best.sub.at) best = { key, sub };
    }
    if (best) {
      pendingSubmits.delete(best.key);
      dirtyForms.delete(best.key);
    }
  }
  broadcast();
}
