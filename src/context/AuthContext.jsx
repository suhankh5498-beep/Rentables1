import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../lib/supabase';
import { SPLASH_SHOW_KEY, SPLASH_PLAYED_KEY } from '../components/PostLoginSplash';
import { RentablesAPI } from '../api/client';

import { ADMIN_EMAILS, ADMIN_EMAIL, isAdminEmail } from '../lib/admin';

const AuthContext = createContext(null);
export { ADMIN_EMAILS, ADMIN_EMAIL, isAdminEmail };

function getAuthCallbackUrl(query = '') {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : (import.meta.env?.VITE_APP_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');
  return `${origin}/auth/callback${query}`;
}

export function mapAuthError(err) {
  const raw = String(err?.message || err?.error_description || err || '').trim();
  const lower = raw.toLowerCase();

  if (!raw) return 'Something went wrong while signing in. Please try again.';
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please double-check your credentials.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address from the confirmation link we sent you before signing in.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try logging in or resetting your password.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts right now. Please wait a moment and try again.';
  }
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'Google Sign-In is not yet enabled on the Supabase project. Add your Google Client ID & Secret in Supabase Auth Providers.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'Network error reaching authentication service. Check your connection and try again.';
  }
  return raw;
}

export function markFreshLoginIntro() {
  try {
    sessionStorage.setItem(SPLASH_SHOW_KEY, 'true');
    sessionStorage.removeItem(SPLASH_PLAYED_KEY);
  } catch {
    // Ignore storage restrictions
  }
  window.dispatchEvent(new CustomEvent('rentables:trigger-intro', { detail: { force: true } }));
}

export function clearIntroSessionFlags() {
  try {
    sessionStorage.removeItem(SPLASH_SHOW_KEY);
    sessionStorage.removeItem(SPLASH_PLAYED_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [kycInfo, setKycInfo] = useState({
    status: 'unverified',
    verified_at: null,
    masked_aadhaar: null,
    masked_mobile: null,
    reference_id: null
  });
  const [loading, setLoading] = useState(true);
  const [googleEnabled, setGoogleEnabled] = useState(null);

  const checkGoogleProvider = useCallback(async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY }
      });
      if (!res.ok) return null;
      const settings = await res.json();
      const enabled = Boolean(settings?.external?.google);
      setGoogleEnabled(enabled);
      return enabled;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void checkGoogleProvider();
  }, [checkGoogleProvider]);

  const mountedRef = useRef(true);

  const loadProfile = useCallback(async (authUser) => {
    if (!authUser?.id) {
      if (mountedRef.current) setProfile(null);
      return null;
    }

    const resolvedEmail = authUser.email || authUser.user_metadata?.email || '';
    const isEmailAdmin = isAdminEmail(resolvedEmail);
    const fallbackProfile = {
      id: authUser.id,
      full_name:
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.email?.split('@')[0] ||
        'Rentables Member',
      email: authUser.email || '',
      avatar_url:
        authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '',
      role: isEmailAdmin ? 'admin' : 'user'
    };

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url, role, created_at, updated_at')
        .eq('id', authUser.id)
        .maybeSingle();

      if (error) {
        if (mountedRef.current) setProfile(fallbackProfile);
        return fallbackProfile;
      }

      if (!data) {
        // Ensure older users or edge cases get a profile row seamlessly
        await supabase.from('profiles').upsert(fallbackProfile, { onConflict: 'id' });
        if (mountedRef.current) setProfile(fallbackProfile);
        return fallbackProfile;
      }

      const normalized = {
        ...data,
        role: isEmailAdmin ? 'admin' : data.role || 'user'
      };
      if (mountedRef.current) setProfile(normalized);
      return normalized;
    } catch {
      if (mountedRef.current) setProfile(fallbackProfile);
      return fallbackProfile;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mountedRef.current) return;
        const activeSession = data?.session || null;
        setSession(activeSession);
        setUser(activeSession?.user || null);
        if (activeSession?.user) {
          await loadProfile(activeSession.user);
        }
        if (mountedRef.current) setLoading(false);
      })
      .catch(() => {
        if (mountedRef.current) setLoading(false);
      });

    const { data: subscriptionWrap } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mountedRef.current) return;
      setSession(nextSession);
      const nextUser = nextSession?.user || null;
      setUser(nextUser);

      if (nextUser) {
        void loadProfile(nextUser);
      } else {
        setProfile(null);
      }

      if (event === 'SIGNED_OUT') {
        clearIntroSessionFlags();
      }
      window.dispatchEvent(new CustomEvent('rentables:auth-synced'));
      setLoading(false);
    });

    return () => {
      mountedRef.current = false;
      subscriptionWrap?.subscription?.unsubscribe();
    };
  }, [loadProfile]);

  const signInWithEmail = useCallback(async ({ email, password }) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email || '').trim(),
      password
    });
    if (error) throw new Error(mapAuthError(error));

    markFreshLoginIntro();
    setSession(data.session);
    setUser(data.user);
    void loadProfile(data.user);
    return data;
  }, [loadProfile]);

  const signUpWithEmail = useCallback(async ({ fullName, email, password }) => {
    const cleanEmail = String(email || '').trim();
    const cleanName = String(fullName || '').trim();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName
        },
        emailRedirectTo: getAuthCallbackUrl()
      }
    });
    if (error) throw new Error(mapAuthError(error));

    const needsEmailConfirmation = !data.session;
    if (!needsEmailConfirmation && data.user) {
      markFreshLoginIntro();
      setSession(data.session);
      setUser(data.user);
      void loadProfile(data.user);
    }

    return {
      user: data.user,
      session: data.session,
      needsEmailConfirmation
    };
  }, [loadProfile]);

  const resendVerificationEmail = useCallback(async (email) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: String(email || '').trim(),
      options: {
        emailRedirectTo: getAuthCallbackUrl()
      }
    });
    if (error) throw new Error(mapAuthError(error));
    return true;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const enabled = await checkGoogleProvider();
    if (enabled === false) {
      throw new Error(
        'Google Sign-In is disabled on this Supabase project (arruzxjnrfcnyhvneway). Enable Google in Supabase Authentication → Providers or log in with Email below.'
      );
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getAuthCallbackUrl(),
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account'
        }
      }
    });
    if (error) throw new Error(mapAuthError(error));
    return data;
  }, [checkGoogleProvider]);

  const resetPassword = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(String(email || '').trim(), {
      redirectTo: getAuthCallbackUrl('?type=recovery')
    });
    if (error) throw new Error(mapAuthError(error));
    return true;
  }, []);

  const updatePassword = useCallback(async (newPassword) => {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(mapAuthError(error));
    return data;
  }, []);

  const signOut = useCallback(async () => {
    clearIntroSessionFlags();
    try {
      await RentablesAPI.logout();
    } catch {
      // Ignore if no server cookie session was set
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(mapAuthError(error));
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  const refreshKycStatus = useCallback(async () => {
    try {
      const res = await RentablesAPI.getKycStatus();
      const next = {
        status: res?.status || 'unverified',
        verified_at: res?.verified_at || null,
        masked_aadhaar: res?.masked_aadhaar || null,
        masked_mobile: res?.masked_mobile || null,
        reference_id: res?.reference_id || null
      };
      if (mountedRef.current) setKycInfo(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (user?.id) {
      void refreshKycStatus();
    } else {
      setKycInfo({
        status: 'unverified',
        verified_at: null,
        masked_aadhaar: null,
        masked_mobile: null,
        reference_id: null
      });
    }
  }, [user?.id, refreshKycStatus]);

  const resolvedUserEmail = user?.email || user?.user_metadata?.email || '';
  const isAdmin = Boolean(user && isAdminEmail(resolvedUserEmail));
  const role = isAdmin ? 'admin' : 'user';
  const isKycVerified =
    kycInfo.status === 'verified' ||
    profile?.kyc_status === 'verified' ||
    user?.user_metadata?.kyc_status === 'verified';

  const value = {
    user,
    session,
    profile,
    kycInfo,
    isKycVerified,
    refreshKycStatus,
    role,
    isAdmin,
    loading,
    googleEnabled,
    checkGoogleProvider,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    signInWithGoogle,
    resetPassword,
    updatePassword,
    refreshProfile: () => loadProfile(user),
    signOut
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
