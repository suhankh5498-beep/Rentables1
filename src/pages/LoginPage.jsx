import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, mapAuthError } from '../context/AuthContext';
import { RentablesTriangleMark } from '../components/RentablesLogoAnimated';
import { SUPABASE_URL } from '../lib/supabase';

const SUPABASE_PROJECT_REF = SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0];
const SUPABASE_AUTH_CALLBACK_URL = `${SUPABASE_URL}/auth/v1/callback`;

function GoogleGIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function getPasswordStrength(pw) {
  if (!pw) return { score: 0, label: '', color: 'bg-slate-200', text: 'text-slate-400' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak (use 8+ chars)', color: 'bg-[#E2664B]', text: 'text-[#E2664B]' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-[#F4A255]', text: 'text-[#C27820]' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-[#28B49E]', text: 'text-[#28B49E]' };
  return { score: 4, label: 'Strong', color: 'bg-[#067D62]', text: 'text-[#067D62]' };
}

export default function LoginPage() {
  const {
    googleEnabled,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    signInWithGoogle,
    resetPassword
  } = useAuth();
  const [copiedCallback, setCopiedCallback] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // mode: 'login' | 'signup' | 'forgot' | 'verify-inbox'
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlError = params.get('error');
    if (urlError) {
      setErrorMsg(mapAuthError(urlError));
    }
  }, [location.search]);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const isBusy = submitting || googleBusy;

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setInfoMsg('');
  };

  const getPostAuthDestination = () => {
    const params = new URLSearchParams(location.search);
    const redirectTo = params.get('redirect');
    return redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('/login')
      ? redirectTo
      : '/';
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
      // Browser navigates away on OAuth redirect
    } catch (err) {
      setErrorMsg(mapAuthError(err));
      setGoogleBusy(false);
    }
  };

  const validateEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanEmail = email.trim();
    if (!validateEmail(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        await resetPassword(cleanEmail);
        setInfoMsg(`Password reset link sent to ${cleanEmail}. Check your inbox or spam folder.`);
      } catch (err) {
        setErrorMsg(mapAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setErrorMsg('For account security, please choose a password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await signUpWithEmail({
          fullName: fullName.trim(),
          email: cleanEmail,
          password
        });
        if (res.needsEmailConfirmation) {
          setMode('verify-inbox');
          setInfoMsg(`We sent a confirmation link to ${cleanEmail}.`);
        } else {
          navigate(getPostAuthDestination(), { replace: true });
        }
      } catch (err) {
        setErrorMsg(mapAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Log In mode
    setSubmitting(true);
    try {
      await signInWithEmail({ email: cleanEmail, password });
      navigate(getPostAuthDestination(), { replace: true });
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg('');
    setResendBusy(true);
    try {
      await resendVerificationEmail(email.trim());
      setInfoMsg(`Verification email resent to ${email.trim()}.`);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setResendBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#162024] flex flex-col lg:grid lg:grid-cols-12">
      {/* Desktop Left Showcase Panel */}
      <aside className="hidden lg:flex lg:col-span-6 bg-[#0D313D] text-[#FAF5EC] border-r border-white/10 p-12 xl:p-16 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 rbl-grid-pattern opacity-60 pointer-events-none" />
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(242, 177, 52, 0.16) 0%, rgba(40, 180, 158, 0.08) 45%, transparent 72%)'
          }}
        />

        <Link to="/" className="relative z-10 flex items-center gap-3 w-fit group">
          <div className="w-10 h-10 rounded-xl bg-[#FAF7F1] border border-white/20 flex items-center justify-center p-1.5 group-hover:scale-105 transition-transform duration-300 ease-expo">
            <RentablesTriangleMark animated={false} className="w-full h-full" />
          </div>
          <span className="font-heading font-bold text-lg tracking-[-0.02em] text-[#FAF5EC]">
            RENTABLES
          </span>
        </Link>

        <div className="relative z-10 max-w-md my-auto py-8">
          <div className="mb-6">
            <RentablesTriangleMark animated={false} className="w-24 h-24" />
          </div>
          <div
            className="flex items-center font-heading font-bold tracking-[-0.03em] leading-none text-[#FAF5EC]"
            style={{ fontSize: 'clamp(2.25rem, 3.6vw, 3rem)' }}
          >
            <span>Rent</span>
            <span className="inline-flex items-center mx-[0.04em] translate-y-[0.04em]">
              <RentablesTriangleMark animated={false} isMini className="w-[0.78em] h-[0.78em]" />
            </span>
            <span>bles</span>
          </div>
          <p className="mt-2.5 font-heading font-semibold uppercase text-[11px] tracking-[0.2em] text-[#F2B134]">
            ACCESS OVER OWNERSHIP
          </p>
          <p className="mt-4 text-sm text-[#FAF5EC]/75 leading-relaxed max-w-[48ch]">
            Shop live verified storefronts, rent neighbor-owned gear, and settle safely with 50/50 escrow protection.
          </p>

          <div className="mt-8 flex flex-col gap-3 text-xs">
            {[
              {
                icon: 'bolt',
                accent: 'text-[#28B49E] bg-[#28B49E]/15',
                title: 'Live Multi-Vendor Inventory',
                desc: 'Real-time stock counters backed directly by Supabase Postgres.'
              },
              {
                icon: 'verified_user',
                accent: 'text-[#F2B134] bg-[#F2B134]/15',
                title: 'Verified Merchants & Specs',
                desc: 'Full material, dimension, and warranty transparency on every SKU.'
              },
              {
                icon: 'shield_lock',
                accent: 'text-[#8CD843] bg-[#8CD843]/15',
                title: 'PKCE Auth & Google Sign-In',
                desc: 'Secure session protection and instant profile synchronization.'
              }
            ].map((item, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.05] border border-white/10"
              >
                <span
                  className={`material-symbols-outlined text-[20px] p-2 rounded-xl shrink-0 ${item.accent}`}
                >
                  {item.icon}
                </span>
                <div>
                  <h3 className="font-heading font-bold text-[#FAF5EC]">{item.title}</h3>
                  <p className="text-[#FAF5EC]/65 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-[11px] text-[#FAF5EC]/50 font-medium tracking-wide">
          Rentables Commerce &amp; Verified Gear Network
        </p>
      </aside>

      {/* Auth Card Column (Desktop Right + Mobile Full) */}
      <main className="lg:col-span-6 flex-1 flex flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-md mb-4 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#134454]/15 hover:border-[#134454] text-xs font-bold text-[#134454] transition-all active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>Back to Rentables</span>
          </Link>
        </div>

        {/* Compact Mobile Brand Header */}
        <div className="lg:hidden flex flex-col items-center mb-6 text-center">
          <RentablesTriangleMark animated={false} className="w-16 h-16 mb-2" />
          <div className="flex items-center font-heading font-bold text-2xl tracking-[-0.025em] text-[#134454]">
            <span>Rent</span>
            <span className="inline-flex items-center mx-[0.04em]">
              <RentablesTriangleMark animated={false} isMini className="w-[0.78em] h-[0.78em]" />
            </span>
            <span>bles</span>
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#134454]/70 mt-1">
            ACCESS OVER OWNERSHIP
          </p>
        </div>

        <div className="w-full max-w-md bg-white rounded-3xl border border-[#134454]/15 shadow-elevated p-6 sm:p-8 flex flex-col gap-5 rbl-enter-up">
          {mode === 'verify-inbox' ? (
            <div className="flex flex-col items-center text-center py-4 gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#28B49E]/15 text-[#28B49E] flex items-center justify-center">
                <span className="material-symbols-outlined text-3xl">mark_email_unread</span>
              </div>
              <div>
                <h1 className="font-heading font-extrabold text-xl text-[#134252]">
                  Check your inbox
                </h1>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {infoMsg || `We sent a verification link to ${email}. Click the link to activate your account and sign in.`}
                </p>
              </div>

              {errorMsg && (
                <div className="w-full p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/30 text-xs text-[#B42318] font-semibold text-left">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={resendBusy}
                onClick={handleResendVerification}
                className="w-full py-3 rounded-xl bg-[#134252] hover:bg-[#0f3441] disabled:opacity-60 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2"
              >
                {resendBusy && (
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                )}
                <span>{resendBusy ? 'Resending...' : 'Resend verification email'}</span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-xs font-bold text-[#28B49E] hover:underline"
              >
                ← Back to Log In
              </button>
            </div>
          ) : (
            <>
              <div>
                <h1 className="font-heading font-extrabold text-xl sm:text-2xl text-[#134252]">
                  {mode === 'login'
                    ? 'Welcome back'
                    : mode === 'signup'
                    ? 'Create your account'
                    : 'Reset your password'}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Sign in to access live merchant storefronts and checkout.'
                    : mode === 'signup'
                    ? 'Join Rentables in seconds with Google or email.'
                    : 'Enter your email and we will send you a secure reset link.'}
                </p>
              </div>

              {/* Primary Google OAuth CTA */}
              {mode !== 'forgot' && (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleGoogleLogin}
                    className="w-full py-3 px-4 rounded-xl bg-white hover:bg-[#F8FAFC] border border-slate-300 hover:border-[#28B49E] text-[#134252] font-bold text-xs sm:text-sm shadow-xs hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60 disabled:pointer-events-none transition-all flex items-center justify-center gap-3 focus:outline-none focus:ring-2 focus:ring-[#28B49E]/40"
                  >
                    {googleBusy ? (
                      <>
                        <span className="w-4 h-4 border-2 border-[#134252]/30 border-t-[#134252] rounded-full animate-spin" />
                        <span>Redirecting to Google...</span>
                      </>
                    ) : (
                      <>
                        <GoogleGIcon />
                        <span>Continue with Google</span>
                      </>
                    )}
                  </button>

                  {googleEnabled === false && (
                    <div className="p-3 rounded-xl bg-[#F4A255]/15 border border-[#F4A255]/45 text-[11px] text-[#134252] flex flex-col gap-1.5">
                      <div className="font-bold flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[15px] text-[#E2664B]">
                          info
                        </span>
                        <span>Google OAuth is turned off in Supabase Auth Providers</span>
                      </div>
                      <p className="text-[#134252]/80 leading-relaxed">
                        Enable Google in{' '}
                        <a
                          href={`https://supabase.com/dashboard/project/${SUPABASE_PROJECT_REF}/auth/providers`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold underline text-[#134252]"
                        >
                          Supabase Auth Providers
                        </a>{' '}
                        with your Google Client ID &amp; Secret, or use Email Sign-In below.
                      </p>
                      <div className="flex items-center gap-1.5 bg-white/90 rounded-lg px-2 py-1 border border-[#F4A255]/30">
                        <code className="text-[10px] truncate flex-1 text-slate-700">
                          {SUPABASE_AUTH_CALLBACK_URL}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(SUPABASE_AUTH_CALLBACK_URL);
                            setCopiedCallback(true);
                            setTimeout(() => setCopiedCallback(false), 2000);
                          }}
                          className="text-[10px] font-extrabold text-[#28B49E] shrink-0"
                        >
                          {copiedCallback ? 'Copied!' : 'Copy URL'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="shrink-0 mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      or continue with email
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>
                </>
              )}

              {/* Mode Tabs */}
              {mode !== 'forgot' && (
                <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F8FAFC] border border-slate-200/80 text-xs font-bold">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => switchMode('login')}
                    className={`py-2 rounded-lg transition-all ${
                      mode === 'login'
                        ? 'bg-white text-[#134252] shadow-xs'
                        : 'text-slate-500 hover:text-[#134252]'
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => switchMode('signup')}
                    className={`py-2 rounded-lg transition-all ${
                      mode === 'signup'
                        ? 'bg-white text-[#134252] shadow-xs'
                        : 'text-slate-500 hover:text-[#134252]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {/* Error / Info Banner */}
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/35 text-xs text-[#B42318] font-semibold flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
                    error
                  </span>
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-[#28B49E]/10 border border-[#28B49E]/35 text-xs text-[#134252] font-semibold flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#28B49E] shrink-0 mt-0.5">
                    check_circle
                  </span>
                  <span>{infoMsg}</span>
                </div>
              )}

              {/* Email Auth Form */}
              <form onSubmit={handleEmailSubmit} className="flex flex-col gap-3.5 text-xs">
                {mode === 'signup' && (
                  <div>
                    <label className="block font-bold text-[#134252] mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      disabled={isBusy}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E] focus:ring-2 focus:ring-[#28B49E]/20 disabled:opacity-60"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-[#134252] mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    disabled={isBusy}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E] focus:ring-2 focus:ring-[#28B49E]/20 disabled:opacity-60"
                  />
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-[#134252]">Password</label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-[11px] font-bold text-[#28B49E] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        disabled={isBusy}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E] focus:ring-2 focus:ring-[#28B49E]/20 disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#134252]"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {showPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>

                    {mode === 'signup' && password.length > 0 && (
                      <div className="mt-2">
                        <div className="grid grid-cols-4 gap-1 h-1">
                          {[1, 2, 3, 4].map((n) => (
                            <span
                              key={n}
                              className={`rounded-full transition-colors ${
                                strength.score >= n ? strength.color : 'bg-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                        <span className={`block text-[10px] font-bold mt-1 ${strength.text}`}>
                          Strength: {strength.label}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {mode === 'signup' && (
                  <div>
                    <label className="block font-bold text-[#134252] mb-1">Confirm Password</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      disabled={isBusy}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E] focus:ring-2 focus:ring-[#28B49E]/20 disabled:opacity-60"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isBusy}
                  className="mt-1 w-full py-3 rounded-xl bg-[#134252] hover:bg-[#1a5568] focus:ring-2 focus:ring-[#28B49E] disabled:opacity-60 text-white font-extrabold text-sm shadow-sm transition-all flex items-center justify-center gap-2"
                >
                  {submitting && (
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  )}
                  <span>
                    {submitting
                      ? mode === 'login'
                        ? 'Signing in...'
                        : mode === 'signup'
                        ? 'Creating account...'
                        : 'Sending link...'
                      : mode === 'login'
                      ? 'Log In'
                      : mode === 'signup'
                      ? 'Create Account'
                      : 'Send Reset Link'}
                  </span>
                </button>

                {mode === 'forgot' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-center text-xs font-bold text-[#28B49E] hover:underline mt-1"
                  >
                    ← Back to Log In
                  </button>
                )}
              </form>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-3 text-[11px] text-slate-500">
                <Link to="/privacy-policy" className="font-bold text-[#134252] hover:text-[#28B49E] hover:underline">
                  Privacy Policy
                </Link>
                <span className="text-slate-300">•</span>
                <Link to="/customer-service" className="font-bold text-[#134252] hover:text-[#28B49E] hover:underline">
                  Customer Service
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
