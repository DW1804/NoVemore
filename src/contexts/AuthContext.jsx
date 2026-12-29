import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { allowedAccount, lockNotice } from '../lib/authLock';
import { supabase, oauthReturn } from '../lib/supabaseClient';

import DataService from '../services/DataService';
// Only a redirect started under this lock may authorize a new OAuth account.
// Consume the intent once, independently of StrictMode effect replays.
const oauthCompletion = oauthReturn ? finishOAuth() : null;
async function finishOAuth() {
  const epoch = DataService.takeOAuthIntent();
  if (!epoch) return;
  const { error } = await supabase.auth.initialize();
  if (error) return;
  const { data } = await supabase.auth.getSession();
  if (data.session) DataService.grantAccount(epoch, data.session.user.id);
}

const AuthContext = createContext({});

const GENERIC_EMAIL_LOGIN_ERROR =
  'Không thể đăng nhập. Vui lòng kiểm tra lại email, mật khẩu hoặc đăng nhập bằng Google.';
const GENERIC_GOOGLE_LOGIN_ERROR =
  'Không thể đăng nhập bằng Google lúc này. Vui lòng thử lại sau.';
const SIGNUP_DISABLED_ERROR =
  'Hiện tại tính năng đăng ký bằng email đang tạm đóng. Vui lòng tiếp tục với Google.';

export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [error, setError] = useState(null);

  const [notice, setNotice] = useState(null);
  const revision = useRef(0);
  const volatileLock = useRef(false);
  const sync = useRef(() => {});

  const clear = useCallback(() => {
    revision.current++;
    setSession(null);
    setUser(null);
    setProfile(null);
    setAuthLoading(false);
  }, []);

  // Fetch user profile from Supabase
  const fetchProfile = useCallback(async (userId) => {
    try {
      const data = await DataService.profile(userId);
      return data;
    } catch (err) {
      console.error('Error fetching profile:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let frozen = false;
    const reconcile = () => {
      if (!mounted || frozen) return;
      const { lock, grant, revoked } = DataService.authBoundary();
      const status = lockNotice(lock, grant, revoked);
      setNotice(volatileLock.current ? 'storage' : status);
      if (status || volatileLock.current) return clear();
      const version = ++revision.current;
      // Never accept an event payload as proof of login. A callback from
      // another tab may arrive after a newer account has taken over.
      setTimeout(async () => {
        if (version !== revision.current) return;
        const { data } = await supabase.auth.getSession();
        if (version !== revision.current) return;
        const next = data?.session;
        const current = DataService.authBoundary();
        if (!allowedAccount(current.lock, current.grant, next?.user)) return clear();
        const account = next.user;
        setSession(next);
        setUser(account);
        setProfile((p) => p?.id === account.id ? p : null);
        setAuthLoading(false);
        const profile = await fetchProfile(account.id);
        if (version === revision.current) setProfile(profile);
      }, 0);
    };
    sync.current = reconcile;
    const boundaryChanged = () => flushSync(() => {
      clear();
      reconcile();
    });
    let hiddenLock;
    const hide = () => {
      hiddenLock = DataService.authBoundary().lock;
      revision.current++;
      frozen = true;
      document.getElementById('root')?.setAttribute('hidden', '');
    };
    const show = (event) => {
      if (!event.persisted) return;
      frozen = false;
      const { lock, grant } = DataService.authBoundary();
      if (hiddenLock !== lock || (lock && grant?.epoch !== lock)) boundaryChanged();
      else reconcile();
      document.getElementById('root')?.removeAttribute('hidden');
    };
    oauthCompletion?.then(reconcile, clear);
    const unwatch = DataService.watchBoundary(boundaryChanged);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') clear();
      reconcile();
    });
    return () => {
      mounted = false;
      revision.current++;
      sync.current = () => {};
      unwatch();
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      subscription.unsubscribe();
    };
  }, [clear, fetchProfile]);

  // Sign In with Google OAuth
  const signInWithGoogle = async () => {
    setError(null);
    try {
      DataService.beginOAuth(DataService.authBoundary().lock);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch {
      setError(GENERIC_GOOGLE_LOGIN_ERROR);
      throw new Error(GENERIC_GOOGLE_LOGIN_ERROR);
    }
  };

  // Sign In with Email & Password (chống user enumeration)
  const signInWithEmail = async (email, password) => {
    setError(null);
    try {
      const { lock } = DataService.authBoundary();
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      if (!data.session || !DataService.grantAccount(lock, data.session.user.id)) throw new Error();
      sync.current();
      return data;
    } catch {
      setError(GENERIC_EMAIL_LOGIN_ERROR);
      throw new Error(GENERIC_EMAIL_LOGIN_ERROR);
    }
  };

  // Email Sign Up is intentionally disabled in PR 6.1 (Auth Hardening - Nhánh B)
  const signUpWithEmail = async () => {
    setError(SIGNUP_DISABLED_ERROR);
    throw new Error(SIGNUP_DISABLED_ERROR);
  };

  // Sign Out
  const signOut = async () => {
    const epoch = crypto.randomUUID();
    flushSync(() => {
      clear();
      setError(null);
      setNotice('pending');
    });
    volatileLock.current = !DataService.lockAccount(epoch);
    sync.current();
    try {
      const { error } = await supabase.auth.signOut();
      if (!error) DataService.markRevoked(epoch);
    } finally {
      sync.current();
    }
  };

  // Refresh profile manually if needed
  const refreshProfile = async () => {
    if (!user) return;
    const version = revision.current;
    const p = await fetchProfile(user.id);
    if (p && version === revision.current) setProfile(p);
  };

  const value = {
    session,
    user,
    profile,
    authLoading,
    notice,
    error,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signOut,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
