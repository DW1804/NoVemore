import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { newClient, detach } from '../lib/supabaseClient';
import { key, matches } from '../lib/authIntent';
import { googlePopup } from '../lib/googlePopup';
import DataService from '../services/DataService';

const AuthContext = createContext({});
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const active = useRef(null);
  const [session, setSession] = useState(null);
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  function lock(tx, revoke = false) {
    if (!tx || active.current !== tx) return;
    active.current = null;
    tx.abort.abort();
    clearTimeout(tx.timer);
    tx.popup?.close();
    tx.sub?.unsubscribe();
    detach(tx.client);
    if (!revoke) void tx.client?.auth.dispose();
    setSession(null);
  }

  useEffect(() => {
    const hide = () => flushSync(() => lock(active.current));
    const show = e => { if (e.persisted) hide(); };
    const check = e => {
      if (e.type === 'storage' && e.key && e.key !== key) return;
      const tx = active.current;
      if (tx?.epoch && !tx.live()) hide();
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    window.addEventListener('storage', check);
    window.addEventListener('focus', check);
    const timer = setInterval(() => check({}), 1000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      window.removeEventListener('storage', check);
      window.removeEventListener('focus', check);
      lock(active.current);
    };
  }, []);

  async function login(google, email, password) {
    if (active.current || pending) throw Error('Busy');
    setNotice('');
    const tx = { id: crypto.randomUUID(), abort: new AbortController(), until: Date.now() + 120000 };
    active.current = tx;
    tx.live = () => active.current === tx && Date.now() < tx.until && DataService.currentEpoch(tx.epoch);
    try {
      if (google) {
        tx.popup = window.open('about:blank', '_blank', 'popup,width=510,height=660');
        if (!tx.popup) {
          setNotice('Hãy cho phép cửa sổ bật lên rồi thử lại.');
          throw Error('Blocked');
        }
      }
      tx.epoch = await DataService.advanceEpoch(() => active.current === tx);
      if (!tx.live()) throw Error('Cancelled');
      tx.client = newClient(tx);
      tx.sub = tx.client.auth.onAuthStateChange((event, next) => {
        if (event === 'SIGNED_OUT' || (tx.session &&
            (!tx.live() || next?.access_token !== tx.session.access_token))) lock(tx);
      }).data.subscription;
      if (google) return await googlePopup(tx);
      const { data, error } = await tx.client.auth.signInWithPassword({ email, password });
      if (error || !tx.live() || !data.session || data.user?.id !== data.session.user.id)
        throw Error('Login failed');
      const verified = await tx.client.auth.getUser(data.session.access_token);
      if (verified.error || !matches(data.session, verified.data.user, tx.live())) throw Error('Invalid');
      tx.session = data.session;
      tx.until = data.session.expires_at * 1000;
      tx.timer = setTimeout(() => lock(tx), tx.until - Date.now());
      setSession(tx.session);
    } catch {
      lock(tx);
      throw Error('Locked');
    }
  }

  async function signOut() {
    const tx = active.current;
    if (!tx?.session) return;
    setPending(true);
    lock(tx, true);
    setNotice('Đã khóa thẻ này. Đang kiểm tra đăng xuất trên máy chủ…');
    let confirmed = false;
    try {
      await DataService.advanceEpoch(() => DataService.currentEpoch(tx.epoch));
      tx.logout = { token: tx.session.access_token, ok: false };
      const result = await tx.client.auth.signOut({ scope: 'local' });
      confirmed = !result.error && tx.logout.ok;
    } catch {
      // Local lock stands even if storage or the server is unavailable.
    } finally {
      tx.logout = null;
      void tx.client.auth.dispose();
      setPending(false);
      setNotice(confirmed ? 'Máy chủ đã nhận đăng xuất phiên này. Mã truy cập còn hiệu lực đến khi hết hạn.'
        : 'Đã khóa thẻ này. Chưa xác nhận đăng xuất trên máy chủ.');
    }
  }

  return <AuthContext.Provider value={{ session, user: session?.user, authLoading: false,
    notice, pending, signOut, signInWithGoogle: () => login(true),
    signInWithEmail: (email, password) => login(false, email, password) }}>
    {children}
  </AuthContext.Provider>;
}
