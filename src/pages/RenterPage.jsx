import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';
import {
  fetchMyOrders,
  submitFinalBalancePayment,
  subscribeToOrders
} from '../services/orderService';
import { calculateSplitAmounts } from '../lib/upi';
import { buildGoogleMapsUrl } from '../utils/locationUtils';
import UpiPaymentBox from '../components/UpiPaymentBox';

function getMilestone1Badge(order) {
  const status = order.upfront_payment_status;
  if (status === 'paid') {
    return { label: 'Paid ✓', cls: 'bg-[#28B49E]/20 text-[#0F766E]' };
  }
  if (status === 'cod_due_at_delivery' || order.upfront_payment_method === 'COD') {
    return { label: 'Pay at Doorstep COD', cls: 'bg-[#F4A255]/25 text-[#9A5B13]' };
  }
  if (status === 'rejected') {
    return { label: 'UTR Rejected', cls: 'bg-[#E2664B]/15 text-[#E2664B]' };
  }
  return { label: 'Verifying UTR', cls: 'bg-[#F4A255]/25 text-[#9A5B13]' };
}

function getMilestone2Badge(order) {
  const status = order.balance_payment_status;
  if (status === 'paid') {
    return { label: 'Fully Paid ✓', cls: 'bg-[#28B49E]/20 text-[#0F766E]' };
  }
  if (status === 'cod_due_at_pickup') {
    return { label: 'Pay Cash at Pickup', cls: 'bg-[#F4A255]/25 text-[#9A5B13]' };
  }
  if (status === 'pending_verification') {
    return { label: 'Verifying UTR', cls: 'bg-[#F4A255]/25 text-[#9A5B13]' };
  }
  if (status === 'due_now' || order.rental_status === 'return_due') {
    return { label: 'Final 50% Due', cls: 'bg-[#E2664B]/15 text-[#E2664B]' };
  }
  return { label: 'Locked until return', cls: 'bg-slate-100 text-slate-600' };
}

export default function RenterPage() {
  const { user: authUser } = useAuth();
  const { showToast } = useRentables();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('active');

  // Final 50% Settlement Modal state
  const [settlingOrder, setSettlingOrder] = useState(null);
  const [settleMode, setSettleMode] = useState('upi'); // 'upi' | 'cod_pickup'
  const [selectedApp, setSelectedApp] = useState('UPI_GPAY');
  const [balanceUtr, setBalanceUtr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!authUser?.id) {
      setOrders([]);
      setLoading(false);
      return;
    }
    try {
      const rows = await fetchMyOrders(authUser.id);
      setOrders(rows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [authUser?.id]);

  useEffect(() => {
    void loadOrders();
    const unsub = subscribeToOrders(() => {
      void loadOrders();
    });
    return () => unsub();
  }, [loadOrders]);

  const activeList = orders.filter(
    (o) => o.rental_status !== 'completed' && o.rental_status !== 'cancelled'
  );
  const completedList = orders.filter(
    (o) => o.rental_status === 'completed' || o.balance_payment_status === 'paid'
  );
  const displayList = tab === 'active' ? activeList : completedList;

  const handleSettleBalance = async (method, utrValue = '') => {
    if (!settlingOrder) return;
    const split = calculateSplitAmounts(settlingOrder.total_amount);
    const balanceAmt = Number(settlingOrder.balance_amount || split.balance);

    setSubmitting(true);
    try {
      const updated = await submitFinalBalancePayment(settlingOrder.id, {
        userId: authUser?.id,
        method,
        utr: utrValue,
        amount: balanceAmt
      });
      setOrders((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setSettlingOrder(null);
      setBalanceUtr('');
      showToast(
        method === 'COD_PICKUP'
          ? 'Cash at Return Pickup scheduled for your final 50%!'
          : 'Final 50% UPI payment submitted for verification!',
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'Unable to submit final 50% payment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-3 sm:px-6 py-8 w-full flex-1 flex flex-col gap-6">
      <div className="bg-[#134252] text-white rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#28B49E]/25 text-[#28B49E] text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            50/50 Split Payment Tracker
          </span>
          <h1 className="font-heading font-extrabold text-2xl sm:text-3xl">
            My Rentals &amp; Final Settlement
          </h1>
          <p className="text-xs sm:text-sm text-white/75 mt-1">
            Track your 1st 50% advance payment and settle the remaining 50% after your rental period ends.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-5 py-2.5 rounded-xl text-xs font-extrabold transition-colors ${
              tab === 'active'
                ? 'bg-[#F4A255] text-[#134252]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Active ({activeList.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('completed')}
            className={`px-5 py-2.5 rounded-xl text-xs font-extrabold transition-colors ${
              tab === 'completed'
                ? 'bg-[#28B49E] text-white'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Completed ({completedList.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-3xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : displayList.length === 0 ? (
        <div className="bg-white rounded-3xl p-14 text-center border border-slate-200 shadow-xs flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-[#134252]/40">
            receipt_long
          </span>
          <h2 className="font-heading font-bold text-xl text-[#134252]">
            {tab === 'active' ? 'No Active Rentals Yet' : 'No Completed Rentals Yet'}
          </h2>
          <p className="text-xs text-slate-500 max-w-md">
            Book gear at Checkout to pay 50% upfront (via GPay, PhonePe, Paytm, or Doorstep COD) and settle the final 50% after return.
          </p>
          <Link
            to="/browse"
            className="mt-2 px-6 py-3 rounded-xl bg-[#134252] text-white font-extrabold text-xs"
          >
            Browse Gear →
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {displayList.map((order) => {
            const split = calculateSplitAmounts(order.total_amount);
            const upfrontAmt = Number(order.upfront_amount || split.upfront);
            const balanceAmt = Number(order.balance_amount || split.balance);
            const m1 = getMilestone1Badge(order);
            const m2 = getMilestone2Badge(order);
            const canSettleBalance =
              order.rental_status !== 'completed' &&
              order.rental_status !== 'cancelled' &&
              (order.balance_payment_status === 'unpaid' ||
                order.balance_payment_status === 'due_now' ||
                !order.balance_payment_status);
            const items = Array.isArray(order.items) ? order.items : [];
            const addr = order.delivery_address || {};

            return (
              <article
                key={order.id}
                className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <span className="font-mono text-[11px] font-bold text-slate-500">
                      Order #{order.id.slice(0, 8).toUpperCase()} • {order.rental_days || 1} day(s)
                    </span>
                    <h2 className="font-heading font-extrabold text-lg text-[#134252] mt-0.5">
                      {items.map((it) => `${it.title} ×${it.qty || 1}`).join(', ') || 'Rental Order'}
                    </h2>
                    {addr.formatted_address && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Deliver to: {addr.formatted_address}
                        {order.delivery_latitude != null && order.delivery_longitude != null && (
                          <a
                            href={buildGoogleMapsUrl(order.delivery_latitude, order.delivery_longitude)}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 text-[#28B49E] font-bold hover:underline"
                          >
                            Map Pin ↗
                          </a>
                        )}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-500 block">Total Rental</span>
                    <span className="font-heading font-extrabold text-xl text-[#134252]">
                      ₹{Number(order.total_amount || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* 2-Step 50/50 Payment Tracker */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Milestone 1 • First 50%
                      </span>
                      <p className="font-heading font-extrabold text-base text-[#134252]">
                        ₹{upfrontAmt.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {order.upfront_payment_method || 'COD'}
                        {order.upfront_utr ? ` • UTR ${order.upfront_utr}` : ''}
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-[10px] font-extrabold ${m1.cls}`}>
                      {m1.label}
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Milestone 2 • Final 50%
                      </span>
                      <p className="font-heading font-extrabold text-base text-[#134252]">
                        ₹{balanceAmt.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {order.balance_payment_method || 'Due after return'}
                        {order.balance_utr ? ` • UTR ${order.balance_utr}` : ''}
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-[10px] font-extrabold ${m2.cls}`}>
                      {m2.label}
                    </span>
                  </div>
                </div>

                {canSettleBalance && (
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setSettlingOrder(order);
                        setSettleMode('upi');
                        setBalanceUtr('');
                      }}
                      className="px-5 py-3 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white font-extrabold text-xs sm:text-sm shadow-xs transition-colors"
                    >
                      Complete Rental &amp; Pay Remaining 50% (₹{balanceAmt.toLocaleString('en-IN')})
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Final 50% Settlement Modal */}
      {settlingOrder && (
        <div
          className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={() => setSettlingOrder(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-7 shadow-2xl border border-slate-200 flex flex-col gap-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#28B49E]/15 text-[#0F766E] text-[10px] font-extrabold uppercase">
                  Final 50% Settlement
                </span>
                <h2 className="font-heading font-extrabold text-xl text-[#134252] mt-1">
                  Pay Remaining ₹
                  {Number(
                    settlingOrder.balance_amount ||
                      calculateSplitAmounts(settlingOrder.total_amount).balance
                  ).toLocaleString('en-IN')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettlingOrder(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSettleMode('upi')}
                className={`p-3 rounded-2xl border-2 text-left text-xs font-extrabold ${
                  settleMode === 'upi'
                    ? 'border-[#28B49E] bg-[#28B49E]/10 text-[#134252]'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Online UPI (GPay / PhonePe / Paytm)
              </button>
              <button
                type="button"
                onClick={() => setSettleMode('cod_pickup')}
                className={`p-3 rounded-2xl border-2 text-left text-xs font-extrabold ${
                  settleMode === 'cod_pickup'
                    ? 'border-[#F4A255] bg-[#F4A255]/15 text-[#134252]'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Cash at Return Pickup
              </button>
            </div>

            {settleMode === 'upi' ? (
              <UpiPaymentBox
                amount={Number(
                  settlingOrder.balance_amount ||
                    calculateSplitAmounts(settlingOrder.total_amount).balance
                )}
                milestoneLabel="Final 50%"
                orderRef={`BAL-${settlingOrder.id.slice(0, 6).toUpperCase()}`}
                selectedApp={selectedApp}
                onSelectApp={setSelectedApp}
                utr={balanceUtr}
                onUtrChange={setBalanceUtr}
                submitting={submitting}
                confirmLabel="Submit Final 50% UPI Payment"
                onConfirm={(appId, validUtr) => void handleSettleBalance(appId, validUtr)}
              />
            ) : (
              <div className="p-4 rounded-2xl bg-[#FFFBEB] border border-[#F4A255]/45 flex flex-col gap-3">
                <p className="text-xs text-[#134252] leading-relaxed">
                  Pay the remaining{' '}
                  <strong>
                    ₹
                    {Number(
                      settlingOrder.balance_amount ||
                        calculateSplitAmounts(settlingOrder.total_amount).balance
                    ).toLocaleString('en-IN')}
                  </strong>{' '}
                  in cash to the pickup delivery partner when returning your gear.
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSettleBalance('COD_PICKUP')}
                  className="w-full py-3 rounded-xl bg-[#134252] hover:bg-[#195367] text-white font-extrabold text-xs sm:text-sm"
                >
                  {submitting ? 'Scheduling...' : 'Confirm Cash at Return Pickup'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
