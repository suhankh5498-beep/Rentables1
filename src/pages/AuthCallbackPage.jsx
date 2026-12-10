import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { markFreshLoginIntro, mapAuthError, useAuth } from '../context/AuthContext';
import { RentablesTriangleMark } from '../components/RentablesLogoAnimated';

export default function AuthCallbackPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { updatePassword } = useAuth();
  const handledRef = useRef(false);

  const [statusText, setStatusText] = useState('Completing secure sign-in...');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (handledRef.current) return undefined;
    handledRef.current = true;
    let active = true;

    async function completeCallback() {
      const searchParams = new URLSearchParams(location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

      const oauthError =
        searchParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error_description') ||
        hashParams.get('error');

      if (oauthError) {
        console.error('[Rentables OAuth Callback Error]:', {
          error: searchParams.get('error') || hashParams.get('error'),
          description: oauthError,
          origin: window.location.origin
        });
        navigate(`/login?error=${encodeURIComponent(oauthError)}`, { replace: true });
        return;
      }

      const authCode = searchParams.get('code');
      const flowType = searchParams.get('type') || hashParams.get('type');

      try {
        // Give detectSessionInUrl a brief tick to finish if already in flight, avoiding double PKCE exchange
        let { data: sessionRes } = await supabase.auth.getSession();
        if (!sessionRes?.session && authCode) {
          await new Promise((r) => setTimeout(r, 120));
          ({ data: sessionRes } = await supabase.auth.getSession());
        }

        if (!sessionRes?.session && authCode) {
          const { data: exchanged, error: exchangeErr } =
            await supabase.auth.exchangeCodeForSession(authCode);
          if (exchangeErr) {
            const { data: retrySession } = await supabase.auth.getSession();
            if (!retrySession?.session) throw exchangeErr;
            sessionRes = retrySession;
          } else {
            sessionRes = exchanged;
          }
        }

        if (!active) return;

        if (!sessionRes?.session) {
          navigate('/login?error=Authentication session could not be verified.', { replace: true });
          return;
        }

        if (flowType === 'recovery') {
          setRecoveryMode(true);
          setStatusText('Set your new Rentables password');
          return;
        }

        // Trigger the PostLoginSplash cleanly upon redirecting home
        markFreshLoginIntro();
        navigate('/', { replace: true });
      } catch (err) {
        if (!active) return;
        const msg = mapAuthError(err);
        navigate(`/login?error=${encodeURIComponent(msg)}`, { replace: true });
      }
    }

    completeCallback();
    return () => {
      active = false;
    };
  }, [location.search, navigate]);

  const handleSaveNewPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (newPassword.length < 8) {
      setErrorMsg('Please enter a password of at least 8 characters.');
      return;
    }
    setSavingPw(true);
    try {
      await updatePassword(newPassword);
      markFreshLoginIntro();
      navigate('/', { replace: true });
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSavingPw(false);
    }
  };

  if (recoveryMode) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl p-7 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <RentablesTriangleMark animated={false} className="w-10 h-10" />
            <div>
              <h1 className="font-heading font-extrabold text-lg text-[#134252]">
                Set New Password
              </h1>
              <p className="text-xs text-slate-500">Choose a strong new password for your account.</p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/30 text-xs text-[#B42318] font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSaveNewPassword} className="flex flex-col gap-3 text-xs">
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm focus:outline-none focus:border-[#28B49E]"
            />
            <button
              type="submit"
              disabled={savingPw}
              className="w-full py-3 rounded-xl bg-[#134252] hover:bg-[#1a5568] text-white font-extrabold text-sm"
            >
              {savingPw ? 'Updating Password...' : 'Save Password & Continue →'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4 px-4">
      <div className="animate-pulse">
        <RentablesTriangleMark animated={false} className="w-20 h-20" />
      </div>
      <div className="text-center">
        <h1 className="font-heading font-extrabold text-lg text-[#134252]">
          Rentables Authentication
        </h1>
        <p className="text-xs text-slate-500 mt-1">{statusText}</p>
      </div>
    </div>
  );
}
