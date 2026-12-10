import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  RotateCw,
  Loader2,
  Smartphone,
  CreditCard,
  Truck
} from 'lucide-react';
import { RentablesAPI } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';
import {
  formatAadhaarGroups,
  stripAadhaarDigits,
  isValidVerhoeffAadhaar,
  stripMobileDigits,
  isValidIndianMobile10
} from '../lib/kycValidation';

const MAX_RESENDS_PER_SESSION = 3;

export default function KycPage() {
  const { kycInfo, isKycVerified, refreshKycStatus, refreshProfile } = useAuth();
  const { refreshState, showToast } = useRentables();

  const [step, setStep] = useState(isKycVerified ? 3 : 1);

  // Step 1 state
  const [aadhaarDigits, setAadhaarDigits] = useState('');
  const [showAadhaar, setShowAadhaar] = useState(false);
  const [mobileDigits, setMobileDigits] = useState('');
  const [consent, setConsent] = useState(false);
  const [step1Error, setStep1Error] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);

  // Step 2 state
  const [sessionId, setSessionId] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [maskedAadhaar, setMaskedAadhaar] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [countdownSec, setCountdownSec] = useState(60);
  const [resendCount, setResendCount] = useState(0);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [step2Error, setStep2Error] = useState('');
  const [sandboxNotice, setSandboxNotice] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');

  // Step 3 state
  const [verifiedDetails, setVerifiedDetails] = useState({
    verified_at: kycInfo?.verified_at || null,
    masked_aadhaar: kycInfo?.masked_aadhaar || null,
    masked_mobile: kycInfo?.masked_mobile || null,
    reference_id: kycInfo?.reference_id || null
  });

  const otpInputRefs = useRef([]);

  useEffect(() => {
    if (isKycVerified) {
      setStep(3);
      setVerifiedDetails((prev) => ({
        verified_at: kycInfo?.verified_at || prev.verified_at,
        masked_aadhaar: kycInfo?.masked_aadhaar || prev.masked_aadhaar,
        masked_mobile: kycInfo?.masked_mobile || prev.masked_mobile,
        reference_id: kycInfo?.reference_id || prev.reference_id
      }));
    }
  }, [isKycVerified, kycInfo]);

  useEffect(() => {
    if (step !== 2 || countdownSec <= 0) return undefined;
    const timer = setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, countdownSec]);

  const aadhaarFormatted = formatAadhaarGroups(aadhaarDigits);
  const aadhaarMaskedDisplay = aadhaarDigits
    .split('')
    .map((ch, idx) => (idx < 8 ? '•' : ch))
    .join('')
    .replace(/(.{4})(?=.)/g, '$1 ');

  const aadhaarValid = isValidVerhoeffAadhaar(aadhaarDigits);
  const mobileValid = isValidIndianMobile10(mobileDigits);

  const handleAadhaarChange = (e) => {
    setStep1Error('');
    setAadhaarDigits(stripAadhaarDigits(e.target.value));
  };

  const handleMobileChange = (e) => {
    setStep1Error('');
    setMobileDigits(stripMobileDigits(e.target.value));
  };

  const handleInitiateOtp = async (isResend = false) => {
    setStep1Error('');
    setStep2Error('');

    if (!aadhaarValid) {
      setStep1Error('Enter a valid 12-digit Aadhaar number (Verhoeff checksum failed).');
      return;
    }
    if (!mobileValid) {
      setStep1Error('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (!consent) {
      setStep1Error('Please confirm consent to receive your Aadhaar KYC verification OTP.');
      return;
    }
    if (isResend && resendCount >= MAX_RESENDS_PER_SESSION) {
      setStep2Error('Maximum 3 OTP resends reached for this session.');
      return;
    }

    setSendingOtp(true);
    try {
      const res = await RentablesAPI.initiateKyc({
        aadhaar: aadhaarDigits,
        mobile: mobileDigits,
        consent: true
      });

      setSessionId(res.verification_session_id);
      setMaskedMobile(res.masked_mobile || `+91 ••••••${mobileDigits.slice(-4)}`);
      setMaskedAadhaar(res.masked_aadhaar || `XXXX XXXX ${aadhaarDigits.slice(-4)}`);
      setOtpDigits(['', '', '', '', '', '']);
      setCountdownSec(60);
      setSandboxNotice(res.sandbox_notice || '');
      setDevOtpHint(res.dev_otp || '');
      if (isResend) {
        setResendCount((prev) => prev + 1);
      }
      setStep(2);
      showToast('6-digit KYC verification OTP sent.', 'success');
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 60);
    } catch (err) {
      const msg = err?.message || 'Unable to send OTP right now.';
      if (isResend) {
        setStep2Error(msg);
      } else {
        setStep1Error(msg);
      }
      showToast(msg, 'error');
    } finally {
      setSendingOtp(false);
    }
  };

  const submitOtpVerification = useCallback(
    async (codeStr) => {
      if (verifyingOtp) return;
      if (!/^\d{6}$/.test(codeStr)) {
        setStep2Error('Please enter all 6 numeric digits of your OTP.');
        return;
      }

      setStep2Error('');
      setVerifyingOtp(true);
      try {
        const res = await RentablesAPI.verifyKycOtp({
          verification_session_id: sessionId,
          otp: codeStr
        });

        setVerifiedDetails({
          verified_at: res.verified_at || new Date().toISOString(),
          masked_aadhaar: res.masked_aadhaar || maskedAadhaar,
          masked_mobile: res.masked_mobile || maskedMobile,
          reference_id: res.reference_id || 'KYC-VERIFIED'
        });

        await Promise.allSettled([refreshKycStatus(), refreshProfile(), refreshState()]);
        showToast('Aadhaar KYC Verified!', 'success');
        setStep(3);
      } catch (err) {
        const msg = err?.message || 'OTP verification failed.';
        setStep2Error(msg);
        showToast(msg, 'error');
      } finally {
        setVerifyingOtp(false);
      }
    },
    [
      verifyingOtp,
      sessionId,
      maskedAadhaar,
      maskedMobile,
      refreshKycStatus,
      refreshProfile,
      refreshState,
      showToast
    ]
  );

  const handleOtpBoxChange = (index, value) => {
    setStep2Error('');
    const clean = String(value || '').replace(/\D/g, '');

    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      otpInputRefs.current[focusIdx]?.focus();
      if (chars.length === 6) {
        void submitOtpVerification(next.join(''));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);

    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    } else if (next.every((d) => d !== '')) {
      void submitOtpVerification(next.join(''));
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((c, i) => {
      next[i] = c;
    });
    setOtpDigits(next);
    setStep2Error('');
    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
    if (pasted.length === 6) {
      void submitOtpVerification(next.join(''));
    }
  };

  const formattedVerifiedTime = verifiedDetails.verified_at
    ? new Date(verifiedDetails.verified_at).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : 'Just now';

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full flex-1 flex items-center rbl-enter-up">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 w-full items-stretch">
        {/* Left Trust Rail */}
        <section className="lg:col-span-5 bg-[#0D313D] text-[#FAF5EC] rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-6 border border-[#134454] shadow-elevated relative overflow-hidden">
          <div className="absolute inset-0 rbl-grid-pattern opacity-55 pointer-events-none" />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F2B134] text-[#0D313D] text-[10px] font-bold uppercase tracking-[0.14em]">
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2.2} />
              Digital Identity Shield
            </span>
            <h1 className="font-heading font-bold text-2xl sm:text-3xl mt-4 leading-[1.12] tracking-[-0.025em]">
              Aadhaar &amp; Mobile OTP Verification
            </h1>
            <p className="text-xs sm:text-sm text-[#FAF5EC]/75 mt-3 leading-relaxed max-w-[42ch]">
              Verify your identity once to unlock peer gear rentals, display a Verified Owner badge,
              and activate ₹50,000 Safety Shield protection.
            </p>
          </div>

          <div className="relative z-10 flex flex-col gap-3 text-xs">
            {[
              {
                Icon: Lock,
                text: 'Zero raw Aadhaar storage — only masked last 4 digits & one-way hash'
              },
              {
                Icon: ShieldCheck,
                text: '₹50,000 Safety Shield covers verified peer handovers'
              },
              {
                Icon: Truck,
                text: 'Required for seamless two-stage courier pickup verification'
              }
            ].map(({ Icon, text }, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/[0.06] border border-white/10"
              >
                <Icon className="w-4 h-4 text-[#F2B134] shrink-0 mt-0.5" strokeWidth={2} />
                <span className="font-medium text-[#FAF5EC]/90 leading-relaxed">{text}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Right 3-Step State Machine Card */}
        <section className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-[#134454]/15 shadow-tactile flex flex-col justify-between">
          <div>
            {/* Progress Header */}
            <div className="flex items-center justify-between pb-5 border-b border-[#134454]/10 mb-6">
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center font-heading font-bold text-sm transition-colors ${
                    step === 3
                      ? 'bg-[#067D62] text-white'
                      : 'bg-[#134454] text-[#FAF5EC]'
                  }`}
                >
                  {step === 3 ? <CheckCircle2 className="w-5 h-5" strokeWidth={2.2} /> : step}
                </div>
                <div>
                  <h2 className="font-heading font-bold text-base text-[#134454]">
                    {step === 1
                      ? 'Step 1: Identity & Consent'
                      : step === 2
                      ? 'Step 2: OTP Confirmation'
                      : 'Step 3: KYC Verified'}
                  </h2>
                  <p className="text-[11px] text-[#536268]">
                    {step === 1
                      ? '12-digit Aadhaar & linked +91 mobile'
                      : step === 2
                      ? 'Enter the 6-digit verification code'
                      : 'Identity verified & Safety Shield active'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5" aria-label={`Step ${step} of 3`}>
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      step === n
                        ? `w-8 ${step === 3 ? 'bg-[#067D62]' : 'bg-[#134454]'}`
                        : n < step
                        ? 'w-3 bg-[#067D62]/60'
                        : 'w-2 bg-[#134454]/15'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* STEP 1: Identity & Consent Input */}
            {step === 1 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleInitiateOtp(false);
                }}
                className="flex flex-col gap-5 text-xs rbl-enter-up"
              >
                {/* Aadhaar Number Input */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="kyc-aadhaar"
                      className="font-bold text-[#134454] uppercase tracking-[0.1em] text-[10px] flex items-center gap-1.5"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-[#067D62]" />
                      <span>12-Digit Aadhaar Number *</span>
                    </label>
                    {aadhaarDigits.length === 12 && (
                      <span
                        className={`text-[10px] font-bold ${
                          aadhaarValid ? 'text-[#067D62]' : 'text-[#D9674A]'
                        }`}
                      >
                        {aadhaarValid ? 'Valid Verhoeff Checksum' : 'Invalid Aadhaar Checksum'}
                      </span>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <input
                      id="kyc-aadhaar"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={showAadhaar ? aadhaarFormatted : aadhaarMaskedDisplay}
                      onChange={handleAadhaarChange}
                      placeholder="XXXX XXXX XXXX"
                      maxLength={14}
                      className={`w-full pr-11 pl-4 py-3 rounded-xl bg-[#FAF7F1] border text-sm font-heading font-bold tracking-[0.14em] tabular-nums text-[#162024] focus:outline-none transition-colors ${
                        aadhaarDigits.length === 12 && !aadhaarValid
                          ? 'border-[#D9674A] focus:border-[#D9674A]'
                          : 'border-[#134454]/18 focus:border-[#134454]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAadhaar((v) => !v)}
                      aria-label={showAadhaar ? 'Mask Aadhaar number' : 'Show Aadhaar number'}
                      className="absolute right-3 p-1.5 rounded-lg text-[#536268] hover:text-[#134454] hover:bg-[#134454]/5 transition-colors"
                    >
                      {showAadhaar ? (
                        <EyeOff className="w-4 h-4" strokeWidth={2} />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={2} />
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#536268] mt-1.5">
                    Never stored in plaintext. Validated via UIDAI Verhoeff algorithm.
                  </p>
                </div>

                {/* Aadhaar-Linked Mobile Input */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="kyc-mobile"
                      className="font-bold text-[#134454] uppercase tracking-[0.1em] text-[10px] flex items-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#067D62]" />
                      <span>Aadhaar-Linked Mobile Number *</span>
                    </label>
                    {mobileDigits.length === 10 && (
                      <span
                        className={`text-[10px] font-bold ${
                          mobileValid ? 'text-[#067D62]' : 'text-[#D9674A]'
                        }`}
                      >
                        {mobileValid ? 'Valid Indian Mobile' : 'Must start with 6–9'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center rounded-xl bg-[#FAF7F1] border border-[#134454]/18 focus-within:border-[#134454] overflow-hidden transition-colors">
                    <span className="px-3.5 py-3 bg-[#EFEAE0] border-r border-[#134454]/12 font-heading font-bold text-sm text-[#134454] tabular-nums select-none">
                      +91
                    </span>
                    <input
                      id="kyc-mobile"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={mobileDigits}
                      onChange={handleMobileChange}
                      placeholder="9876543210"
                      maxLength={10}
                      className="flex-1 px-3.5 py-3 bg-transparent text-sm font-heading font-bold tracking-[0.06em] tabular-nums text-[#162024] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Explicit Consent Checkbox */}
                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FAF7F1] border border-[#134454]/12 cursor-pointer hover:border-[#134454]/25 transition-colors">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => {
                      setStep1Error('');
                      setConsent(e.target.checked);
                    }}
                    className="mt-0.5 w-4 h-4 accent-[#134454] rounded cursor-pointer shrink-0"
                  />
                  <span className="text-xs text-[#162024] leading-relaxed font-medium">
                    I consent to verify my identity via OTP sent to my Aadhaar-linked mobile number
                    for KYC authorization.
                  </span>
                </label>

                {step1Error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-3 rounded-xl bg-[#D9674A]/10 border border-[#D9674A]/30 text-xs text-[#B42318] font-semibold"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{step1Error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sendingOtp || !aadhaarValid || !mobileValid || !consent}
                  className="w-full py-3.5 px-5 rounded-xl bg-[#134454] hover:bg-[#0D313D] active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none text-[#FAF5EC] font-bold text-sm flex items-center justify-center gap-2 transition-all"
                >
                  {sendingOtp ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending Verification OTP...</span>
                    </>
                  ) : (
                    <span>Send Verification OTP</span>
                  )}
                </button>
              </form>
            )}

            {/* STEP 2: OTP Confirmation */}
            {step === 2 && (
              <div className="flex flex-col gap-5 text-xs rbl-enter-up">
                <div className="flex flex-wrap items-center justify-between gap-2 p-4 rounded-2xl bg-[#FAF7F1] border border-[#134454]/12">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#536268]">
                      OTP Dispatched To
                    </span>
                    <span className="font-heading font-bold text-sm text-[#134454] tabular-nums mt-0.5 block">
                      {maskedMobile}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setStep2Error('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#067D62] hover:underline"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Change details</span>
                  </button>
                </div>

                {sandboxNotice && (
                  <div className="p-3.5 rounded-xl bg-[#F2B134]/15 border border-[#F2B134]/40 text-[#134454] flex flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em]">
                      DEV SANDBOX MODE
                    </span>
                    <p className="text-xs font-medium">
                      {sandboxNotice}
                      {devOtpHint ? (
                        <strong className="ml-1.5 font-heading tracking-widest bg-white px-2 py-0.5 rounded border border-[#134454]/15">
                          {devOtpHint}
                        </strong>
                      ) : null}
                    </p>
                  </div>
                )}

                {/* 6-Digit Segmented OTP Input */}
                <div>
                  <label className="block font-bold text-[#134454] uppercase tracking-[0.1em] text-[10px] mb-2.5">
                    Enter 6-Digit Verification OTP
                  </label>
                  <div
                    className="grid grid-cols-6 gap-2 sm:gap-3"
                    onPaste={handleOtpPaste}
                  >
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        aria-label={`OTP digit ${idx + 1}`}
                        value={digit}
                        onChange={(e) => handleOtpBoxChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        className="h-12 sm:h-14 w-full text-center font-heading font-bold text-xl tabular-nums rounded-xl bg-[#FAF7F1] border border-[#134454]/20 focus:border-[#134454] focus:bg-white focus:ring-2 focus:ring-[#134454]/15 focus:outline-none text-[#134454] transition-all"
                      />
                    ))}
                  </div>
                </div>

                {/* Countdown & Resend */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#536268] tabular-nums">
                    {countdownSec > 0
                      ? `Resend available in ${countdownSec}s`
                      : `Resends remaining: ${MAX_RESENDS_PER_SESSION - resendCount}`}
                  </span>
                  <button
                    type="button"
                    disabled={
                      countdownSec > 0 ||
                      sendingOtp ||
                      resendCount >= MAX_RESENDS_PER_SESSION
                    }
                    onClick={() => void handleInitiateOtp(true)}
                    className="inline-flex items-center gap-1.5 font-bold text-[#134454] hover:text-[#067D62] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${sendingOtp ? 'animate-spin' : ''}`} />
                    <span>Resend OTP</span>
                  </button>
                </div>

                {step2Error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-3 rounded-xl bg-[#D9674A]/10 border border-[#D9674A]/30 text-xs text-[#B42318] font-semibold"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{step2Error}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={verifyingOtp || otpDigits.some((d) => !d)}
                  onClick={() => void submitOtpVerification(otpDigits.join(''))}
                  className="w-full py-3.5 px-5 rounded-xl bg-[#067D62] hover:bg-[#056550] active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
                >
                  {verifyingOtp ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying OTP...</span>
                    </>
                  ) : (
                    <span>Verify &amp; Complete KYC</span>
                  )}
                </button>
              </div>
            )}

            {/* STEP 3: Verification Result & Persistent Status */}
            {step === 3 && (
              <div className="flex flex-col items-center text-center py-4 gap-5 rbl-enter-up">
                <div className="w-16 h-16 rounded-2xl bg-[#067D62]/12 border border-[#067D62]/30 text-[#067D62] flex items-center justify-center">
                  <CheckCircle2 className="w-9 h-9" strokeWidth={2} />
                </div>

                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#067D62]/10 text-[#067D62] text-[10px] font-bold uppercase tracking-[0.14em] mb-2">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    KYC Verified
                  </span>
                  <h3 className="font-heading font-bold text-2xl text-[#134454]">
                    Identity Verified Successfully
                  </h3>
                  <p className="text-xs text-[#536268] mt-1.5 max-w-[44ch] mx-auto leading-relaxed">
                    Your Aadhaar-linked verification is complete. Peer rentals, owner payouts, and
                    ₹50,000 Safety Shield protection are now unlocked.
                  </p>
                </div>

                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-xs bg-[#FAF7F1] border border-[#134454]/12 rounded-2xl p-4">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#536268] font-semibold">
                      Verified Timestamp
                    </span>
                    <span className="font-heading font-bold text-[#134454] tabular-nums mt-0.5 block">
                      {formattedVerifiedTime}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-[#536268] font-semibold">
                      Reference ID
                    </span>
                    <span className="font-heading font-bold text-[#134454] tabular-nums mt-0.5 block truncate">
                      {verifiedDetails.reference_id || 'KYC-VERIFIED'}
                    </span>
                  </div>
                  {verifiedDetails.masked_aadhaar && (
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#536268] font-semibold">
                        Masked Aadhaar
                      </span>
                      <span className="font-heading font-bold text-[#134454] tabular-nums mt-0.5 block">
                        {verifiedDetails.masked_aadhaar}
                      </span>
                    </div>
                  )}
                  {verifiedDetails.masked_mobile && (
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-[#536268] font-semibold">
                        Verified Mobile
                      </span>
                      <span className="font-heading font-bold text-[#134454] tabular-nums mt-0.5 block">
                        {verifiedDetails.masked_mobile}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Link
                    to="/browse"
                    className="px-5 py-3 rounded-xl bg-[#134454] hover:bg-[#0D313D] active:scale-[0.98] text-[#FAF5EC] font-bold text-xs transition-all"
                  >
                    Browse Verified Gear
                  </Link>
                  <Link
                    to="/list-product"
                    className="px-5 py-3 rounded-xl bg-[#F2B134] hover:bg-[#E4A122] active:scale-[0.98] text-[#0D313D] font-bold text-xs transition-all"
                  >
                    List Gear &amp; Earn
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
