import { acceptOnce } from './authIntent.js';

export function callback(win) {
  const q = new URLSearchParams(win.location.search);
  win.history.replaceState(null, '', '/');
  if (win.opener && !win.opener.closed && [...q].length === 2 && q.has('intent') && q.has('code'))
    win.opener.postMessage({ type: 'oauth-code', intent: q.get('intent'), code: q.get('code') }, win.location.origin);
  win.document.body.textContent = 'Quay lại thẻ ban đầu. Nếu đã đóng thẻ, hãy đăng nhập lại.';
}

// SDK owns the verifier in this disposable client's private memory.
// Only the original intent can consume its flowId.
export async function googlePopup(tx) {
  const { origin } = location;
  const { data, error } = await tx.client.auth.signInWithOAuth({
    provider: 'google', options: { skipBrowserRedirect: true,
      redirectTo: origin + '/auth/callback?intent=' + tx.id },
  });
  if (error || !data.flowId || !tx.live() || tx.popup.closed) throw Error('Cancelled');
  const consume = acceptOnce(tx.popup, origin, tx.id, tx.live);
  const code = await new Promise((resolve, reject) => {
    function finish(value) {
      clearInterval(timer);
      window.removeEventListener('message', receive);
      value ? resolve(value) : reject(Error('Cancelled'));
    }
    function receive(event) {
      const value = consume(event);
      if (value) finish(value);
    }
    const timer = setInterval(() => {
      if (tx.popup.closed || !tx.live()) finish();
    }, 250);
    window.addEventListener('message', receive);
    tx.popup.location.replace(data.url);
  });
  if (!tx.live()) throw Error('Cancelled');
  tx.popup.close();
  await tx.client.auth.exchangeCodeForSession(code, { flowId: data.flowId });
  // No trusted fresh Google identity proof yet. Never promote an OAuth session.
  throw Error('Fresh identity required');
}
