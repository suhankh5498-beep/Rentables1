import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart, getEffectiveUnitPrice } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useDeliveryLocation } from '../context/LocationContext';
import { useRentables } from '../context/RentablesContext';
import {
  calculateSplitAmounts,
  RENTABLES_UPI_ID,
  IS_PLACEHOLDER_UPI,
  buildUpiUri,
  launchUpiApp,
  isValidUtr
} from '../lib/upi';
import { createSplitOrder } from '../services/orderService';
import CheckoutStepper from '../components/CheckoutStepper';
import QrCodeSvg from '../components/QrCodeSvg';

const DELIVERY_SLOTS = [
  'Morning 9 AM – 1 PM',
  'Afternoon 1 PM – 5 PM',
  'Evening 5 PM – 9 PM'
];

const PAYMENT_TABS = [
  {
    id: 'PHONEPE',
    label: 'PhonePe',
    badge: 'UPI',
    accent: '#5F259F',
    vpaPlaceholder: 'yourname@ybl',
    appSchemeId: 'UPI_PHONEPE'
  },
  {
    id: 'GPAY',
    label: 'Google Pay',
    badge: 'UPI',
    accent: '#1A73E8',
    vpaPlaceholder: 'yourname@okaxis',
    appSchemeId: 'UPI_GPAY'
  },
  {
    id: 'PAYTM',
    label: 'Paytm',
    badge: 'UPI',
    accent: '#00BAF2',
    vpaPlaceholder: 'yourname@paytm',
    appSchemeId: 'UPI_PAYTM'
  },
  {
    id: 'COD',
    label: 'Cash on Delivery (COD)',
    badge: 'Pay 50% at Doorstep',
    accent: '#F4A255'
  }
];

export default function CheckoutPage() {
  const { items, subtotal, totalDeposit, clearCart } = useCart();
  const { user, isAdmin } = useAuth();
  const { activeAddress, openPicker } = useDeliveryLocation();
  const { showToast } = useRentables();
  const navigate = useNavigate();

  const [step, setStep] = useState(2); // 2 = Delivery & Dates, 3 = Payment
  const [startDate, setStartDate] = useState(() => {
    const tmr = new Date(Date.now() + 86400000);
    return tmr.toISOString().slice(0, 10);
  });
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);

  const [activePayTab, setActivePayTab] = useState('PHONEPE');
  const [upiMode, setUpiMode] = useState('qr'); // 'qr' | 'vpa'
  const [upiVpa, setUpiVpa] = useState('');
  const [vpaVerified, setVpaVerified] = useState(false);
  const [utr, setUtr] = useState('');
  const [utrError, setUtrError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const deliveryFee = 0;
  const maxRentalDays = useMemo(() => {
    let maxD = 1;
    for (const it of items) {
      maxD = Math.max(maxD, Number(it.rentalDays) || 1);
    }
    return maxD;
  }, [items]);

  const { total, upfront, balance } = useMemo(
    () => calculateSplitAmounts(subtotal + deliveryFee),
    [subtotal, deliveryFee]
  );

  const returnDateDisplay = useMemo(() => {
    try {
      const d = new Date(startDate);
      d.setDate(d.getDate() + maxRentalDays);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return startDate;
    }
  }, [startDate, maxRentalDays]);

  const orderRef = useMemo(() => `REN-${Date.now().toString().slice(-6)}`, []);
  const upiUri = useMemo(
    () => buildUpiUri({ amount: upfront, orderRef, note: 'RentablesOrder 50% Advance' }),
    [upfront, orderRef]
  );

  const activeTabMeta = PAYMENT_TABS.find((t) => t.id === activePayTab) || PAYMENT_TABS[0];

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(RENTABLES_UPI_ID);
      showToast('UPI ID copied!', 'success');
    } catch {
      showToast(`UPI ID: ${RENTABLES_UPI_ID}`, 'info');
    }
  };

  const handleVerifyVpa = () => {
    const clean = upiVpa.trim();
    if (!/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(clean)) {
      setVpaVerified(false);
      showToast('Enter a valid UPI ID (e.g., name@ybl or name@okaxis).', 'error');
      return;
    }
    setVpaVerified(true);
    showToast('UPI ID format verified ✓', 'success');
  };

  const handlePlaceOrder = async (method) => {
    setErrorMsg('');
    setUtrError('');

    if (!activeAddress?.formatted_address) {
      showToast('Please select a delivery address first.', 'error');
      openPicker();
      return;
    }

    if (method !== 'COD') {
      if (!isValidUtr(utr)) {
        setUtrError('Please enter a valid 12-digit UTR / UPI Reference ID.');
        return;
      }
      if (upiMode === 'vpa' && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(upiVpa.trim())) {
        setErrorMsg('Please enter and verify your UPI ID (e.g., yourname@ybl).');
        return;
      }
    }

    setSubmitting(true);
    try {
      const order = await createSplitOrder({
        user,
        items,
        rentalDays: maxRentalDays,
        deliveryFee,
        deliveryDate: startDate,
        deliverySlot,
        deliveryAddress: activeAddress,
        upfrontPaymentMethod: method,
        upfrontUtr: method === 'COD' ? '' : utr.trim(),
        upiVpa: method === 'COD' ? '' : upiVpa.trim()
      });
      clearCart();
      showToast('Order placed! 50/50 split schedule confirmed.', 'success');
      navigate(`/order-confirmation/${order.id}`, { replace: true });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to place order right now.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex-1 flex flex-col">
        <CheckoutStepper activeStep={2} />
        <main className="max-w-xl mx-auto px-4 py-14 w-full flex-1">
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-4xl text-[#28B49E]">shopping_bag</span>
            <h1 className="font-heading font-extrabold text-xl text-[#134252]">Your Bag is Empty</h1>
            <p className="text-xs text-slate-500">Add gear to proceed with 50/50 checkout.</p>
            <Link to="/browse" className="mt-2 px-6 py-3 rounded-xl bg-[#134252] text-white text-xs font-extrabold">
              Browse Live Gear →
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex-1 flex flex-col">
      <CheckoutStepper activeStep={step} onStepClick={(s) => s < step && setStep(s)} />

      <main className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-7 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Action Panel (~65%) */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            {step === 2 ? (
              <>
                {/* Step 2: Delivery Address */}
                <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#28B49E]/15 text-[#28B49E] flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[20px]">location_on</span>
                      </div>
                      {activeAddress?.formatted_address ? (
                        <div className="min-w-0 text-xs">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#28B49E]">
                            {activeAddress.label || 'Delivery Pin'}
                          </span>
                          <p className="font-heading font-extrabold text-base text-[#134252] mt-0.5">
                            {activeAddress.flat_details ? `${activeAddress.flat_details}, ` : ''}
                            {activeAddress.area || activeAddress.city}
                          </p>
                          <p className="text-slate-500 mt-0.5">{activeAddress.formatted_address}</p>
                        </div>
                      ) : (
                        <div className="text-xs">
                          <p className="font-extrabold text-[#E2664B]">Delivery Address Required</p>
                          <p className="text-slate-500 mt-0.5">
                            Select a Google Maps delivery pin to continue.
                          </p>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openPicker()}
                      className="px-3.5 py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 text-[#134252] text-xs font-extrabold shrink-0"
                    >
                      Change / Add New Address
                    </button>
                  </div>
                </section>

                {/* Step 2: Rental Start Date & Delivery Slot */}
                <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col gap-4">
                  <h2 className="font-heading font-extrabold text-lg text-[#134252]">
                    Rental Start Date &amp; Delivery Slot
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134252] mb-1.5">
                        Rental Start Date
                      </label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm font-bold text-[#134252]"
                      />
                      <span className="block text-[11px] text-[#0F766E] font-semibold mt-1">
                        Estimated Return: {returnDateDisplay} ({maxRentalDays} day{maxRentalDays > 1 ? 's' : ''})
                      </span>
                    </div>

                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134252] mb-1.5">
                        Preferred Doorstep Slot
                      </label>
                      <div className="flex flex-col gap-2">
                        {DELIVERY_SLOTS.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setDeliverySlot(slot)}
                            className={`px-3.5 py-2.5 rounded-xl border text-left text-xs font-bold transition-all ${
                              deliverySlot === slot
                                ? 'border-[#28B49E] bg-[#28B49E]/10 text-[#134252]'
                                : 'border-slate-200 bg-[#F8FAFC] text-slate-600'
                            }`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!activeAddress?.formatted_address) {
                        showToast('Please select a delivery address first.', 'error');
                        openPicker();
                        return;
                      }
                      setStep(3);
                    }}
                    className="mt-2 w-full py-3.5 rounded-xl bg-[#134252] hover:bg-[#195367] text-white font-extrabold text-sm transition-colors"
                  >
                    PROCEED TO PAYMENT →
                  </button>
                </section>
              </>
            ) : (
              /* Step 3: Ajio-Style Vertical-Tab Payment Workspace */
              <section className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-4 bg-[#134252] text-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h1 className="font-heading font-extrabold text-lg">
                      Choose Payment Mode
                    </h1>
                    <p className="text-[11px] text-white/75">
                      Pay ₹{upfront.toLocaleString('en-IN')} (50%) now or at doorstep • Remaining ₹{balance.toLocaleString('en-IN')} after return
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    ← Edit Delivery
                  </button>
                </div>

                {IS_PLACEHOLDER_UPI && isAdmin && (
                  <div className="mx-5 mt-4 p-3 rounded-xl bg-[#F4A255]/20 border border-[#F4A255]/45 text-[11px] text-[#9A5B13] font-semibold">
                    Admin Reminder: Using fallback UPI ID (<code>{RENTABLES_UPI_ID}</code>). Paste your real <code>VITE_RENTABLES_UPI_ID</code> in <code>.env.local</code>.
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Left Vertical Payment Selector Tabs */}
                  <div className="md:col-span-4 bg-[#F8FAFC] border-b md:border-b-0 md:border-r border-slate-200 flex flex-col">
                    {PAYMENT_TABS.map((tab) => {
                      const isActive = activePayTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setActivePayTab(tab.id);
                            setErrorMsg('');
                            setUtrError('');
                          }}
                          className={`px-4 py-4 text-left border-b border-slate-200/80 flex items-center justify-between gap-2 transition-all ${
                            isActive
                              ? 'bg-white border-l-4 border-l-[#28B49E] font-extrabold text-[#134252]'
                              : 'text-slate-600 hover:bg-white/60 font-semibold'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-7 h-7 rounded-lg text-white text-[10px] font-extrabold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: tab.accent }}
                            >
                              {tab.id === 'COD' ? '₹' : tab.label.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="text-xs sm:text-sm truncate">{tab.label}</span>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[9px] font-extrabold text-[#134252] shrink-0">
                            {tab.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Center Active Payment Workspace */}
                  <div className="md:col-span-8 p-5 sm:p-6 flex flex-col gap-4">
                    {errorMsg && (
                      <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/30 text-xs font-bold text-[#9F2D18]">
                        {errorMsg}
                      </div>
                    )}

                    {activePayTab === 'COD' ? (
                      <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2.5 py-1 rounded-full bg-[#F4A255]/25 text-[#9A5B13] text-[10px] font-extrabold uppercase">
                            Doorstep 50/50 COD
                          </span>
                          <h2 className="font-heading font-extrabold text-lg text-[#134252]">
                            Cash on Delivery
                          </h2>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#FFFBEB] border border-[#F4A255]/45 text-xs sm:text-sm text-[#134252] space-y-2 leading-relaxed">
                          <p>• Inspect your gear at your doorstep when our delivery partner arrives.</p>
                          <p>
                            • Pay <strong>₹{upfront.toLocaleString('en-IN')} (50%)</strong> in Cash or UPI on delivery.
                          </p>
                          <p>
                            • Pay the remaining <strong>₹{balance.toLocaleString('en-IN')} (50%)</strong> once your rental period finishes.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handlePlaceOrder('COD')}
                          className="w-full py-3.5 rounded-xl bg-[#134252] hover:bg-[#195367] disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm transition-colors"
                        >
                          {submitting
                            ? 'Placing COD Order...'
                            : `PLACE COD ORDER — PAY ₹${upfront.toLocaleString('en-IN')} AT DOORSTEP`}
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                          <div>
                            <h2 className="font-heading font-extrabold text-lg text-[#134252]">
                              Pay via {activeTabMeta.label}
                            </h2>
                            <p className="text-xs text-[#0F766E] font-bold">
                              Pay ₹{upfront.toLocaleString('en-IN')} (50% Advance)
                            </p>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            Remaining ₹{balance.toLocaleString('en-IN')} after return
                          </span>
                        </div>

                        {/* Ajio Mode A (QR / Open App) vs Mode B (Pay via UPI ID) */}
                        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-extrabold">
                          <button
                            type="button"
                            onClick={() => setUpiMode('qr')}
                            className={`py-2 rounded-lg transition-colors ${
                              upiMode === 'qr'
                                ? 'bg-[#134252] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            Scan QR / Open App
                          </button>
                          <button
                            type="button"
                            onClick={() => setUpiMode('vpa')}
                            className={`py-2 rounded-lg transition-colors ${
                              upiMode === 'vpa'
                                ? 'bg-[#134252] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            Pay via UPI ID (VPA)
                          </button>
                        </div>

                        {upiMode === 'qr' ? (
                          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
                            <QrCodeSvg value={upiUri} size={156} />
                            <div className="flex-1 min-w-0 w-full flex flex-col gap-2.5 text-xs">
                              <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-[#134252] truncate">
                                  {RENTABLES_UPI_ID}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyUpi()}
                                  className="px-2.5 py-1 rounded-lg bg-[#134252] text-white text-[10px] font-extrabold shrink-0"
                                >
                                  Copy UPI ID
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  launchUpiApp(activeTabMeta.appSchemeId, {
                                    amount: upfront,
                                    orderRef,
                                    note: 'RentablesOrder'
                                  })
                                }
                                className="w-full py-2.5 px-3 rounded-xl text-white font-extrabold text-xs"
                                style={{ backgroundColor: activeTabMeta.accent }}
                              >
                                Open {activeTabMeta.label} ↗
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col gap-2.5 text-xs">
                            <label className="font-extrabold text-[#134252] uppercase text-[10px] tracking-wider">
                              Your {activeTabMeta.label} UPI ID
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={upiVpa}
                                onChange={(e) => {
                                  setUpiVpa(e.target.value);
                                  setVpaVerified(false);
                                }}
                                placeholder={activeTabMeta.vpaPlaceholder}
                                className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#134252]"
                              />
                              <button
                                type="button"
                                onClick={handleVerifyVpa}
                                className="px-4 py-2.5 rounded-xl bg-[#134252] text-white font-extrabold text-xs shrink-0"
                              >
                                Verify UPI ID
                              </button>
                            </div>
                            {vpaVerified && (
                              <span className="text-[11px] font-extrabold text-[#0F766E]">
                                ✓ Verified UPI ID format ({upiVpa.trim()})
                              </span>
                            )}
                          </div>
                        )}

                        {/* 12-Digit UTR Input */}
                        <div>
                          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134252] mb-1">
                            12-Digit UTR / UPI Reference ID *
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={12}
                            value={utr}
                            onChange={(e) => {
                              setUtrError('');
                              setUtr(e.target.value.replace(/\D/g, '').slice(0, 12));
                            }}
                            placeholder="e.g. 412345678901"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 font-mono text-sm font-bold text-[#134252]"
                          />
                          <span className="block text-[11px] text-slate-500 mt-1">
                            Find the 12-digit UTR / UPI Ref No. in your {activeTabMeta.label} transaction details.
                          </span>
                          {utrError && (
                            <span className="block text-[11px] font-bold text-[#E2664B] mt-1">
                              {utrError}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handlePlaceOrder(activePayTab)}
                          className="w-full py-3.5 rounded-xl bg-[#28B49E] hover:bg-[#219986] disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm uppercase transition-colors"
                        >
                          {submitting
                            ? 'Confirming Payment...'
                            : `PAY ₹${upfront.toLocaleString('en-IN')} VIA ${activeTabMeta.label.toUpperCase()}`}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* Right Sticky Order Details Card + Trust Strip (~35%) */}
          <aside className="lg:col-span-4 flex flex-col gap-4 sticky top-24">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col gap-4">
              <h2 className="font-heading font-extrabold text-base text-[#134252] uppercase tracking-wider">
                Order Details
              </h2>

              <div className="flex flex-col gap-2.5 max-h-48 overflow-y-auto pr-1">
                {items.map((item) => {
                  const unit = getEffectiveUnitPrice(item);
                  const d = Math.max(1, Number(item.rentalDays) || 1);
                  const lineTotal = unit * d * (item.qty || 1);
                  const img =
                    (Array.isArray(item.images) && item.images[0]) ||
                    '/assets/images/asset_01.jpg';
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2.5 pb-2 border-b border-slate-100 text-xs"
                    >
                      <img
                        src={img}
                        alt={item.title}
                        className="w-11 h-11 rounded-xl object-cover bg-[#F8FAFC] border border-slate-200 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-[#134252] truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {d}d × {item.qty || 1}
                        </p>
                      </div>
                      <span className="font-extrabold text-[#134252] shrink-0">
                        ₹{lineTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>

              {activeAddress?.formatted_address && (
                <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200 text-xs flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-extrabold uppercase text-[#28B49E]">
                      Delivering To
                    </span>
                    <p className="font-bold text-[#134252] truncate">
                      {activeAddress.area || activeAddress.city}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPicker()}
                    className="text-[11px] font-extrabold text-[#28B49E] hover:underline shrink-0"
                  >
                    Edit
                  </button>
                </div>
              )}

              <div className="space-y-2 text-xs pt-1">
                <div className="flex justify-between text-slate-600">
                  <span>Rental Subtotal</span>
                  <span>₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                {totalDeposit > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Refundable Deposit</span>
                    <span>₹{totalDeposit.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee</span>
                  <span className="font-extrabold text-[#28B49E]">FREE</span>
                </div>
                <div className="flex justify-between font-heading font-extrabold text-base text-[#134252] pt-2 border-t border-slate-200">
                  <span>Total Payable</span>
                  <span>₹{total.toLocaleString('en-IN')}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Includes 2.5% Rentables platform &amp; protection fee
                </p>
              </div>

              <div className="rounded-2xl bg-[#F8FAFC] border border-[#28B49E]/35 p-3.5 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-[#0F766E]">Pay Now / At Delivery (50%)</span>
                  <strong className="font-heading text-lg text-[#0F766E]">
                    ₹{upfront.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="flex justify-between items-center pt-1.5 border-t border-slate-200">
                  <span className="text-slate-600">Pay After Rental Ends (50%)</span>
                  <strong className="text-[#134252]">₹{balance.toLocaleString('en-IN')}</strong>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 text-[11px] font-bold text-[#134252] text-center shadow-xs">
              100% Secure Payments • Verified Gear • 50/50 Split Protection
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
