import React, { useState, useMemo } from 'react';
import QrCodeSvg from './QrCodeSvg';
import {
  UPI_APPS,
  RENTABLES_UPI_ID,
  IS_PLACEHOLDER_UPI,
  buildUpiUri,
  launchUpiApp,
  isValidUtr
} from '../lib/upi';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';

export default function UpiPaymentBox({
  amount,
  milestoneLabel = '50% Advance',
  orderRef,
  selectedApp,
  onSelectApp,
  utr,
  onUtrChange,
  onConfirm,
  confirmLabel,
  submitting = false
}) {
  const { isAdmin } = useAuth();
  const { showToast } = useRentables();
  const [utrError, setUtrError] = useState('');

  const activeApp = UPI_APPS.find((a) => a.id === selectedApp) || UPI_APPS[0];
  const upiUri = useMemo(
    () =>
      buildUpiUri({
        amount,
        orderRef,
        note: `Rentables ${milestoneLabel}`
      }),
    [amount, orderRef, milestoneLabel]
  );

  const handleCopy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(String(text));
      showToast(`${label} copied!`, 'success');
    } catch {
      showToast(`${label}: ${text}`, 'info');
    }
  };

  const handleConfirmClick = () => {
    setUtrError('');
    if (!isValidUtr(utr)) {
      setUtrError('Please enter a valid 12-digit UTR / UPI Reference number (digits only).');
      return;
    }
    onConfirm(activeApp.id, String(utr).trim());
  };

  return (
    <div className="flex flex-col gap-4">
      {IS_PLACEHOLDER_UPI && isAdmin && (
        <div className="p-3 rounded-xl bg-[#F4A255]/20 border border-[#F4A255]/45 text-[11px] text-[#9A5B13] font-semibold">
          Admin Reminder: Using placeholder UPI ID (<code>{RENTABLES_UPI_ID}</code>). Paste your real <code>VITE_RENTABLES_UPI_ID</code> in <code>.env.local</code>.
        </div>
      )}

      {/* 3 Branded App Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        {UPI_APPS.map((app) => {
          const isSelected = activeApp.id === app.id;
          return (
            <button
              key={app.id}
              type="button"
              onClick={() => onSelectApp(app.id)}
              className={`p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center gap-1 ${
                isSelected
                  ? `${app.bgClass} shadow-xs scale-[1.01]`
                  : 'bg-white border-slate-200 hover:border-slate-300 text-[#134252]'
              }`}
            >
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-extrabold"
                style={{ backgroundColor: app.accent }}
              >
                {app.shortLabel.slice(0, 2).toUpperCase()}
              </span>
              <span className="text-xs font-extrabold">{app.label}</span>
            </button>
          );
        })}
      </div>

      {/* Exact Amount + Live Dynamic QR + Copy Controls */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row items-center gap-5">
        <div className="shrink-0 flex flex-col items-center gap-2">
          <QrCodeSvg value={upiUri} size={172} />
          <span className="text-[10px] font-bold text-slate-500">
            Scan with GPay, PhonePe or Paytm
          </span>
        </div>

        <div className="flex-1 min-w-0 w-full flex flex-col gap-3 text-xs">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#28B49E]/15 text-[#0F766E] font-extrabold self-start">
            <span>
              Pay ₹{Number(amount || 0).toLocaleString('en-IN')} ({milestoneLabel})
            </span>
          </div>

          <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase text-slate-400">
                Rentables UPI ID
              </span>
              <span className="font-mono font-bold text-[#134252] truncate block">
                {RENTABLES_UPI_ID}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(RENTABLES_UPI_ID, 'UPI ID')}
              className="px-2.5 py-1.5 rounded-lg bg-[#134252] text-white text-[11px] font-extrabold shrink-0"
            >
              Copy UPI ID
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy(String(amount), 'Amount')}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-[#134252] font-bold text-[11px]"
            >
              Copy Amount (₹{amount})
            </button>
            <button
              type="button"
              onClick={() =>
                launchUpiApp(activeApp.id, {
                  amount,
                  orderRef,
                  note: `Rentables ${milestoneLabel}`
                })
              }
              className="px-3.5 py-2 rounded-xl text-white font-extrabold text-[11px] inline-flex items-center gap-1"
              style={{ backgroundColor: activeApp.accent }}
            >
              <span>
                Open {activeApp.label} to Pay ₹{Number(amount || 0).toLocaleString('en-IN')} ↗
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 12-Digit UTR Input */}
      <div>
        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134252] mb-1">
          12-Digit UTR / Transaction Reference ID *
        </label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={12}
          value={utr}
          onChange={(e) => {
            setUtrError('');
            onUtrChange(e.target.value.replace(/\D/g, '').slice(0, 12));
          }}
          placeholder="e.g. 412345678901"
          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 font-mono text-sm font-bold text-[#134252] focus:outline-none focus:border-[#28B49E]"
        />
        <span className="block text-[11px] text-slate-500 mt-1">
          Paste the 12-digit UTR/UPI Ref ID from your payment receipt
        </span>
        {utrError && <span className="block text-[11px] font-bold text-[#E2664B] mt-1">{utrError}</span>}
      </div>

      <button
        type="button"
        disabled={submitting}
        onClick={handleConfirmClick}
        className="w-full py-3.5 rounded-xl bg-[#28B49E] hover:bg-[#219986] disabled:opacity-60 text-white font-extrabold text-sm shadow-sm transition-colors"
      >
        {submitting
          ? 'Recording Payment...'
          : confirmLabel || `Confirm 50% UPI Payment (₹${Number(amount || 0).toLocaleString('en-IN')})`}
      </button>
    </div>
  );
}
