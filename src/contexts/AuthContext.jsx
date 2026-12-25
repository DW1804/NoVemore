import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';

import DataService from '../services/DataService';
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
    let isMounted = true;

    // Supabase emits INITIAL_SESSION as well as subsequent sign-in changes.
    let revision = 0;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!isMounted) return;
      const version = ++revision;
      const account = next?.user ?? null;
      setSession(next);
      setUser(account);
      setProfile((p) => (p?.id === account?.id ? p : null));
      setAuthLoading(false);
      // Keep database requests outside the auth callback.
      if (account)
        setTimeout(async () => {
          if (!isMounted || revision !== version) return;
          const p = await fetchProfile(account.id);
          if (isMounted && revision === version) setProfile(p);
        }, 0);
    });
    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  // Sign In with Google OAuth
  const signInWithGoogle = async () => {
    setError(null);
    try {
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
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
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
    setError(null);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setSession(null);
      setUser(null);
      setProfile(null);
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  // Refresh profile manually if needed
  const refreshProfile = async () => {
    if (!user) return;
    const p = await fetchProfile(user.id);
    if (p) setProfile(p);
  };

  const value = {
    session,
    user,
    profile,
    authLoading,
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
