import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchOrderById } from '../services/orderService';
import { buildGoogleMapsUrl } from '../utils/locationUtils';

const METHOD_LABELS = {
  PHONEPE: 'PhonePe (UPI)',
  GPAY: 'Google Pay (UPI)',
  PAYTM: 'Paytm (UPI)',
  UPI_PHONEPE: 'PhonePe (UPI)',
  UPI_GPAY: 'Google Pay (UPI)',
  UPI_PAYTM: 'Paytm (UPI)',
  COD: 'Cash on Delivery (50% COD)'
};

export default function OrderConfirmationPage() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchOrderById(orderId)
      .then((row) => {
        if (active) setOrder(row);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  if (loading) {
    return (
      <main className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="w-10 h-10 border-4 border-[#28B49E]/25 border-t-[#28B49E] rounded-full animate-spin" />
      </main>
    );
  }

  if (!order) {
    return (
      <main className="max-w-xl mx-auto px-4 py-14 w-full flex-1">
        <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center">
          <h1 className="font-heading font-extrabold text-xl text-[#134252]">Order Not Found</h1>
          <Link to="/renter" className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#134252] text-white text-xs font-extrabold">
            Track in My Rentals →
          </Link>
        </div>
      </main>
    );
  }

  const isCod = order.upfront_payment_method === 'COD';
  const methodLabel = METHOD_LABELS[order.upfront_payment_method] || order.upfront_payment_method;
  const addr = order.delivery_address || {};
  const items = Array.isArray(order.items) ? order.items : [];

  return (
    <main className="min-h-screen bg-[#F8FAFC] py-9 px-3 sm:px-6 flex-1">
      <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-[#28B49E]/35 shadow-lg p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#28B49E]/15 text-[#28B49E] flex items-center justify-center shrink-0 animate-pulse">
            <span className="material-symbols-outlined text-4xl">check_circle</span>
          </div>
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-[#28B49E] text-white text-[10px] font-extrabold uppercase">
              {methodLabel}
            </span>
            <h1 className="font-heading font-extrabold text-2xl text-[#134252] mt-1">
              Order Placed Successfully ✓
            </h1>
            <p className="text-xs text-slate-500 font-mono">Order ID: {order.id}</p>
          </div>
        </div>

        {/* Ordered Gear Thumbnails */}
        {items.length > 0 && (
          <div className="flex flex-col gap-2.5 p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Ordered Gear
            </span>
            {items.map((it, idx) => (
              <div key={idx} className="flex items-center gap-3 text-xs">
                <img
                  src={it.image || '/assets/images/asset_01.jpg'}
                  alt={it.title}
                  className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[#134252] truncate">{it.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {it.rental_days || order.rental_days || 1} day(s) × {it.qty || 1}
                  </p>
                </div>
                <strong className="text-[#134252]">
                  ₹{Number((it.unit_price || 0) * (it.rental_days || order.rental_days || 1) * (it.qty || 1)).toLocaleString('en-IN')}
                </strong>
              </div>
            ))}
          </div>
        )}

        {/* 50/50 Receipt */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 text-xs">
            <span className="text-[10px] font-extrabold uppercase text-[#0F766E]">
              First 50% Status
            </span>
            <p className="font-heading font-extrabold text-xl text-[#134252] mt-1">
              ₹{Number(order.upfront_amount || 0).toLocaleString('en-IN')}
            </p>
            <p className="font-semibold text-slate-600 mt-1">
              {isCod
                ? `₹${Number(order.upfront_amount || 0).toLocaleString('en-IN')} Due at Doorstep (COD)`
                : `UTR #${order.upfront_utr} • Verifying`}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 text-xs">
            <span className="text-[10px] font-extrabold uppercase text-[#9A5B13]">
              Remaining 50% Schedule
            </span>
            <p className="font-heading font-extrabold text-xl text-[#134252] mt-1">
              ₹{Number(order.balance_amount || 0).toLocaleString('en-IN')}
            </p>
            <p className="font-semibold text-slate-600 mt-1">
              Due after rental period ends
            </p>
          </div>
        </div>

        {/* Delivery Address + Slot */}
        <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 text-xs space-y-1">
          <span className="text-[10px] font-extrabold uppercase text-slate-500">
            Delivery Address &amp; Schedule
          </span>
          <p className="font-bold text-[#134252]">
            {addr.label ? `${addr.label}: ` : ''}
            {addr.flat_details ? `${addr.flat_details}, ` : ''}
            {addr.area || addr.city}
          </p>
          <p className="text-slate-600">{addr.formatted_address}</p>
          {(order.delivery_date || order.delivery_slot) && (
            <p className="font-semibold text-[#0F766E] pt-0.5">
              Scheduled: {order.delivery_date || ''} {order.delivery_slot ? `• ${order.delivery_slot}` : ''}
            </p>
          )}
          {order.delivery_latitude != null && order.delivery_longitude != null && (
            <a
              href={buildGoogleMapsUrl(order.delivery_latitude, order.delivery_longitude)}
              target="_blank"
              rel="noreferrer"
              className="inline-block pt-1 font-extrabold text-[#28B49E] hover:underline"
            >
              Open Delivery Pin in Google Maps ↗
            </a>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/renter"
            className="flex-1 py-3.5 rounded-xl bg-[#134252] hover:bg-[#195367] text-white font-extrabold text-sm text-center"
          >
            Track in My Rentals →
          </Link>
          <Link
            to="/"
            className="py-3.5 px-5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[#134252] font-extrabold text-sm text-center"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </main>
  );
}
