import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { RentablesAPI } from '../api/client';
import { useRentables } from '../context/RentablesContext';

export default function KycPage() {
  const { user, refreshState, showToast } = useRentables();

  const [step, setStep] = useState(user?.kycVerified ? 3 : 1);
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [location, setLocation] = useState(user?.location || '');
  const [aadhaar, setAadhaar] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [busyOtp, setBusyOtp] = useState(false);
  const [busyVerify, setBusyVerify] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(true);

  useEffect(() => {
    if (user?.kycVerified) {
      setStep(3);
    } else {
      setName((prev) => prev || user?.name || '');
      setPhone((prev) => prev || user?.phone || '');
      setLocation((prev) => prev || user?.location || 'Bengaluru');
    }
  }, [user]);

  const handleStep1Next = () => {
    if (!name.trim()) return showToast('Please enter your full legal name.', 'error');
    if (phone.replace(/\D/g, '').length < 10) {
      return showToast('Please enter a valid 10-digit mobile number.', 'error');
    }
    if (!location.trim()) return showToast('Please enter your neighborhood or city.', 'error');
    setStep(2);
  };

  const handleSendOtp = async () => {
    setBusyOtp(true);
    try {
      const res = await RentablesAPI.sendOtp(phone, aadhaar);
      setOtpSent(true);
      setDemoOtp(res.verificationCode || '');
      showToast(`OTP generated: ${res.verificationCode}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyOtp(false);
    }
  };

  const handleVerifyKyc = async () => {
    setBusyVerify(true);
    try {
      await RentablesAPI.verifyKyc({
        name: name.trim(),
        phone: phone.trim(),
        location: location.trim(),
        aadhaar: aadhaar.trim(),
        otp: otpInput.trim()
      });
      await refreshState();
      showToast('Aadhaar KYC Verified!', 'success');
      setStep(3);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyVerify(false);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 w-full flex-1 flex items-center">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 w-full items-stretch">
        {/* Left Trust Card */}
        <section className="lg:col-span-5 bg-[#14505C] text-[#FAF5EC] rounded-3xl p-8 flex flex-col justify-between gap-6 shadow-xl">
          <div>
            <span className="px-3 py-1 rounded-full bg-[#F2B134] text-[#1E2A2F] text-[10px] font-extrabold uppercase tracking-wider">
              Digital Identity Shield
            </span>
            <h1 className="font-heading font-extrabold text-3xl mt-4 leading-tight">
              Aadhaar KYC Verification
            </h1>
            <p className="text-xs sm:text-sm text-[#FAF5EC]/80 mt-3 leading-relaxed">
              Verify once to unlock peer rentals, showcase a Verified Owner badge on your live listings, and activate ₹50,000 Safety Shield protection.
            </p>
          </div>

          <div className="flex flex-col gap-3 text-xs">
            {[
              { icon: 'verified_user', text: 'Masked Aadhaar storage — full ID never exposed' },
              { icon: 'shield', text: '₹50,000 Safety Shield covers verified handovers' },
              { icon: 'local_shipping', text: 'Required for seamless courier pickup verification' }
            ].map((item, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 p-3 rounded-2xl bg-white/10 border border-white/15"
              >
                <span className="material-symbols-outlined text-[#F2B134] text-[20px]">
                  {item.icon}
                </span>
                <span className="font-semibold">{item.text}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Right 3-Step Card */}
        <section className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-[#14505C]/15 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-5 border-b border-[#14505C]/10 mb-6">
              <div className="flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-extrabold text-xs ${
                    step === 3 ? 'bg-[#8CD843] text-[#1E2A2F]' : 'bg-[#14505C] text-[#FAF5EC]'
                  }`}
                >
                  {step === 3 ? '✓' : step}
                </div>
                <div>
                  <h2 className="font-heading font-extrabold text-base text-[#1E2A2F]">
                    {step === 1
                      ? 'Step 1: Your Profile'
                      : step === 2
                      ? 'Step 2: Digital Aadhaar KYC'
                      : 'Verified Member'}
                  </h2>
                  <p className="text-[11px] text-[#1E2A2F]/65">
                    {step === 1
                      ? 'Enter your real legal details'
                      : step === 2
                      ? 'Verify 12-digit Aadhaar via OTP'
                      : 'Safety Shield active'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`h-2 rounded-full transition-all ${
                      step === n
                        ? `w-8 ${step === 3 ? 'bg-[#8CD843]' : 'bg-[#14505C]'}`
                        : 'w-2 bg-[#14505C]/20'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Step 1 */}
            {step === 1 && (
              <div className="flex flex-col gap-4 text-xs">
                <div>
                  <label className="block font-bold text-[#14505C] uppercase tracking-wider text-[10px] mb-1">
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="As printed on Aadhaar"
                    className="w-full px-4 py-3 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm focus:outline-none focus:border-[#14505C]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#14505C] uppercase tracking-wider text-[10px] mb-1">
                    10-Digit Mobile Number *
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-4 py-3 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm focus:outline-none focus:border-[#14505C]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#14505C] uppercase tracking-wider text-[10px] mb-1">
                    Neighborhood / City *
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Indiranagar, Bengaluru"
                    className="w-full px-4 py-3 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm focus:outline-none focus:border-[#14505C]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleStep1Next}
                  className="mt-2 w-full py-3.5 rounded-full bg-[#14505C] hover:bg-[#0f3f49] text-[#FAF5EC] font-extrabold text-sm transition-colors"
                >
                  Continue to Aadhaar OTP →
                </button>
              </div>
            )}

            {/* Step 2 */}
            {step === 2 && (
              <div className="flex flex-col gap-4 text-xs">
                <div>
                  <label className="block font-bold text-[#14505C] uppercase tracking-wider text-[10px] mb-1">
                    12-Digit Aadhaar Number *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={14}
                      value={aadhaar}
                      onChange={(e) => setAadhaar(e.target.value)}
                      placeholder="1234 5678 9012"
                      className="flex-1 px-4 py-3 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm font-mono font-bold focus:outline-none focus:border-[#14505C]"
                    />
                    <button
                      type="button"
                      disabled={busyOtp}
                      onClick={handleSendOtp}
                      className="px-5 py-3 rounded-xl bg-[#F2B134] hover:bg-[#e3a327] text-[#1E2A2F] font-extrabold whitespace-nowrap"
                    >
                      {busyOtp ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  </div>
                </div>

                {otpSent && (
                  <div className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#F2B134] flex flex-col gap-2.5">
                    <div className="flex items-center justify-between font-bold">
                      <span>Enter 6-Digit Verification OTP</span>
                      {demoOtp && (
                        <span className="text-[#14505C] font-mono">Code: {demoOtp}</span>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="6-digit OTP"
                      className="w-full px-4 py-3 text-center text-lg font-bold font-mono tracking-[0.4em] rounded-xl bg-white border border-[#14505C]/20 focus:outline-none focus:border-[#14505C]"
                    />
                  </div>
                )}

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF5EC] border border-[#14505C]/15 text-[11px] text-[#1E2A2F]/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privacyConsent}
                    onChange={(e) => setPrivacyConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#14505C] shrink-0"
                  />
                  <span>
                    I consent to Rentables verifying my Aadhaar KYC metadata under the{' '}
                    <Link to="/privacy-policy" className="font-extrabold text-[#14505C] underline hover:text-[#28B49E]">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>

                <div className="flex gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-1/3 py-3.5 rounded-full bg-[#EFE7D6] text-[#1E2A2F] font-bold"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    disabled={busyVerify || !privacyConsent}
                    onClick={handleVerifyKyc}
                    className="w-2/3 py-3.5 rounded-full bg-[#8CD843] hover:bg-[#7bc735] disabled:opacity-50 text-[#1E2A2F] font-extrabold text-sm flex items-center justify-center gap-2"
                  >
                    <span>{busyVerify ? 'Verifying...' : 'Verify & Activate'}</span>
                    <span className="material-symbols-outlined text-[18px]">verified</span>
                  </button>
                </div>
              </div>
            )}

            {/* Step 3 */}
            {step === 3 && (
              <div className="flex flex-col items-center text-center py-4 gap-5">
                <div className="w-16 h-16 rounded-full bg-[#8CD843]/20 text-[#14505C] flex items-center justify-center">
                  <span className="material-symbols-outlined text-4xl text-[#8CD843]">
                    verified_user
                  </span>
                </div>
                <div>
                  <span className="inline-block px-3 py-1 rounded-full bg-[#8CD843]/25 text-[#14505C] text-xs font-extrabold mb-2">
                    Aadhaar Verified
                  </span>
                  <h3 className="font-heading font-extrabold text-2xl text-[#1E2A2F]">
                    Ready to Rent & Lend
                  </h3>
                  <p className="text-xs text-[#1E2A2F]/70 mt-1 max-w-sm">
                    Your identity is verified and ₹50,000 Safety Shield protection is active on your account.
                  </p>
                </div>

                <div className="w-full bg-[#FAF5EC] p-5 rounded-2xl border border-[#14505C]/15 text-left text-xs flex flex-col gap-2.5">
                  <div className="flex justify-between">
                    <span className="text-[#1E2A2F]/65">Member</span>
                    <span className="font-bold text-[#1E2A2F]">{user?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#1E2A2F]/65">Phone</span>
                    <span className="font-bold text-[#1E2A2F]">{user?.phone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#1E2A2F]/65">Masked Aadhaar</span>
                    <span className="font-bold font-mono text-[#1E2A2F]">
                      {user?.aadhaarMasked}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#1E2A2F]/65">Safety Shield</span>
                    <span className="font-extrabold text-[#14505C]">₹50,000 Active</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 w-full">
                  <Link
                    to="/browse"
                    className="py-3 rounded-full bg-[#F2B134] hover:bg-[#e3a327] text-[#1E2A2F] font-extrabold text-xs text-center"
                  >
                    Browse Gear →
                  </Link>
                  <Link
                    to="/owner"
                    className="py-3 rounded-full bg-[#14505C] hover:bg-[#0f3f49] text-[#FAF5EC] font-extrabold text-xs text-center"
                  >
                    List Your Product →
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="pt-5 mt-6 border-t border-[#14505C]/10 flex items-center justify-between text-xs text-[#1E2A2F]/60">
            <Link to="/" className="hover:text-[#14505C] font-semibold">
              ← Back to Home
            </Link>
            <span className="flex items-center gap-1 font-semibold">
              <span className="material-symbols-outlined text-[14px] text-[#8CD843]">lock</span>
              Encrypted Verification
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
