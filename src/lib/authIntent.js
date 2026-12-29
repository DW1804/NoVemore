export const key = 'novemore.v2.auth_state';

export function readEpoch(store) {
  const raw = store.getItem(key);
  if (raw === null) return null;
  const row = JSON.parse(raw);
  if (row?.schemaVersion !== 1 || Object.keys(row).length !== 2 ||
      !Number.isSafeInteger(row.epoch) || row.epoch < 1) throw Error('Invalid epoch');
  return row.epoch;
}

export function advance(locks, storage, live) {
  return locks.request(key, { mode: 'exclusive' }, () => {
    if (!live()) throw Error('Cancelled');
    const store = storage();
    const epoch = (readEpoch(store) ?? 0) + 1;
    store.setItem(key, JSON.stringify({ schemaVersion: 1, epoch }));
    if (readEpoch(store) !== epoch) throw Error('Write failed');
    return epoch;
  });
}

export function acceptOnce(popup, origin, intent, live) {
  let used = false;
  return event => {
    const d = event.data;
    if (used || !popup || popup.closed || event.source !== popup || event.origin !== origin ||
        !live() || d?.type !== 'oauth-code' || d.intent !== intent ||
        typeof d.code !== 'string' || !/^[\w-]{16,512}$/.test(d.code)) return null;
    used = true;
    return d.code;
  };
}

export function matches(session, verified, live) {
  return Boolean(live && session?.user?.id && session.user.id === verified?.id &&
    session.access_token && session.expires_at * 1000 > Date.now());
}

// Evidence for this client's local-scope logout only. Never infer JWT invalidation.
export function logoutReceipt(request, response, base, token, live) {
  const url = base + '/auth/v1/logout?scope=local';
  return Boolean(live && token && request.method === 'POST' && request.url === url &&
    request.headers.get('authorization') === 'Bearer ' + token &&
    response.url === url && !response.redirected && response.status === 204);
}
