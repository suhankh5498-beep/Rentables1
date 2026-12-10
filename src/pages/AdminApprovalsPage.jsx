import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';
import {
  fetchAdminGearListings,
  reviewGearListing,
  subscribeToGearListings
} from '../services/gearService';
import {
  fetchAdminOrders,
  adminUpdateOrderPayment,
  subscribeToOrders
} from '../services/orderService';
import { buildGoogleMapsUrl } from '../utils/locationUtils';
import { calculateOrderCommission } from '../lib/commission';

const STATUS_TABS = [
  { id: 'pending_approval', label: 'Pending Approval' },
  { id: 'approved', label: 'Approved / Live' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' }
];

function formatSubmittedAt(iso) {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(iso);
  }
}

export default function AdminApprovalsPage() {
  const { user: authUser } = useAuth();
  const { showToast } = useRentables();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight') || '';

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [section, setSection] = useState('listings'); // 'listings' | 'orders'
  const [orders, setOrders] = useState([]);
  const [orderBusyId, setOrderBusyId] = useState(null);
  const [activeTab, setActiveTab] = useState('pending_approval');
  const [busyId, setBusyId] = useState(null);

  // Inline rejection input state keyed by listing ID
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Photo zoom lightbox modal
  const [zoomImage, setZoomImage] = useState(null);

  const loadQueue = useCallback(async () => {
    setError('');
    try {
      const [rows, orderRows] = await Promise.all([
        fetchAdminGearListings('all'),
        fetchAdminOrders().catch(() => [])
      ]);
      setListings(rows);
      setOrders(orderRows);
    } catch (err) {
      setError(err?.message || 'Unable to load listing approval queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    const unsubscribe = subscribeToGearListings(() => {
      void loadQueue();
    });
    const unsubOrders = subscribeToOrders(() => {
      void loadQueue();
    });
    const onFocus = () => {
      void loadQueue();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      unsubscribe();
      unsubOrders();
      window.removeEventListener('focus', onFocus);
    };
  }, [loadQueue]);

  const orderKpis = useMemo(() => {
    const activeOrders = orders.filter(
      (o) => o.rental_status !== 'cancelled' && o.status !== 'CANCELLED'
    );
    return activeOrders.reduce(
      (acc, order) => {
        const totalBill = Number(order.total_amount || 0);
        const fallback = calculateOrderCommission(totalBill);
        const comm =
          order.commission_amount != null
            ? Number(order.commission_amount)
            : fallback.commissionAmount;
        const payout =
          order.owner_payout_amount != null
            ? Number(order.owner_payout_amount)
            : fallback.ownerPayoutAmount;

        acc.grossVolume += totalBill;
        acc.totalCommission += comm;
        if (order.rental_status === 'completed') {
          acc.realizedCommission += comm;
        } else {
          acc.pendingCommission += comm;
        }
        if (order.owner_payout_status !== 'paid_to_owner') {
          acc.pendingOwnerPayouts += payout;
        }
        return acc;
      },
      {
        grossVolume: 0,
        totalCommission: 0,
        realizedCommission: 0,
        pendingCommission: 0,
        pendingOwnerPayouts: 0
      }
    );
  }, [orders]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const item of listings) {
      if (item.listing_status === 'pending_approval') pending += 1;
      else if (item.listing_status === 'approved') approved += 1;
      else if (item.listing_status === 'rejected') rejected += 1;
    }
    return {
      pending_approval: pending,
      approved,
      rejected,
      all: listings.length
    };
  }, [listings]);

  const filteredListings = useMemo(() => {
    if (activeTab === 'all') return listings;
    return listings.filter((item) => item.listing_status === activeTab);
  }, [listings, activeTab]);

  const handleApprove = async (item) => {
    setBusyId(item.id);
    try {
      const updated = await reviewGearListing(item.id, {
        status: 'approved',
        reviewerId: authUser?.id
      });
      setListings((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, ...updated } : row))
      );
      showToast('Approved! Product is now live on Rentables.', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to approve listing.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (item) => {
    setBusyId(item.id);
    try {
      const updated = await reviewGearListing(item.id, {
        status: 'rejected',
        rejectionReason: rejectionReason.trim() || 'Did not meet listing quality guidelines.',
        reviewerId: authUser?.id
      });
      setListings((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, ...updated } : row))
      );
      setRejectingId(null);
      setRejectionReason('');
      showToast(`Rejected "${item.title}".`, 'info');
    } catch (err) {
      showToast(err?.message || 'Failed to reject listing.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnpublish = async (item) => {
    setBusyId(item.id);
    try {
      const updated = await reviewGearListing(item.id, {
        status: 'pending_approval',
        reviewerId: authUser?.id
      });
      setListings((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, ...updated } : row))
      );
      showToast(`Moved "${item.title}" back to Pending Approval.`, 'info');
    } catch (err) {
      showToast(err?.message || 'Failed to unpublish listing.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderAction = async (orderId, patch, toastMsg) => {
    setOrderBusyId(orderId);
    try {
      const updated = await adminUpdateOrderPayment(orderId, patch);
      setOrders((prev) => prev.map((row) => (row.id === orderId ? updated : row)));
      showToast(toastMsg, 'success');
    } catch (err) {
      showToast(err?.message || 'Unable to update order payment.', 'error');
    } finally {
      setOrderBusyId(null);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8FAFC] py-7 px-3 sm:px-6 flex-1">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Header */}
        <section className="bg-[#134252] text-white rounded-3xl p-6 sm:p-8 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4A255]/20 text-[#F4A255] text-[10px] font-extrabold uppercase tracking-wider mb-2">
              <span className="material-symbols-outlined text-[14px]">admin_panel_settings</span>
              <span>Admin Approval Gate</span>
            </div>
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl tracking-tight">
              Product Listing Approvals
            </h1>
            <p className="text-xs sm:text-sm text-white/75 mt-1">
              Review seller submissions before they go live on the Rentables Homepage, Search, and Category feeds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Refresh</span>
            </button>
            <Link
              to="/admin/listings"
              className="px-4 py-2.5 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Pipeline Ops</span>
            </Link>
          </div>
        </section>

        {/* Top Section Switcher: Product Approvals vs Orders & 50/50 Payments */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSection('listings')}
            className={`px-5 py-2.5 rounded-2xl text-xs font-extrabold transition-all ${
              section === 'listings'
                ? 'bg-[#134252] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-[#134252]'
            }`}
          >
            Product Approvals ({counts.pending_approval})
          </button>
          <button
            type="button"
            onClick={() => setSection('orders')}
            className={`px-5 py-2.5 rounded-2xl text-xs font-extrabold transition-all ${
              section === 'orders'
                ? 'bg-[#28B49E] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-[#134252]'
            }`}
          >
            Orders &amp; 50/50 Payments ({orders.length})
          </button>
        </div>

        {section === 'orders' ? (
          <div className="flex flex-col gap-4">
            {/* Top KPI Summary Strip (3 Cards) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Total Gross Volume
                </span>
                <p className="font-heading font-extrabold text-2xl text-[#134252] mt-1">
                  ₹{Number(orderKpis.grossVolume.toFixed(2)).toLocaleString('en-IN')}
                </p>
                <span className="text-[11px] text-slate-500">
                  Across {orders.length} order{orders.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="bg-[#28B49E]/10 rounded-2xl border border-[#28B49E]/35 p-4 shadow-xs">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F766E]">
                  Rentables Commission (2.5%)
                </span>
                <p className="font-heading font-extrabold text-2xl text-[#0F766E] mt-1">
                  ₹{Number(orderKpis.totalCommission.toFixed(2)).toLocaleString('en-IN')}
                </p>
                <span className="text-[11px] font-semibold text-[#134252]/75">
                  Realized: ₹{Number(orderKpis.realizedCommission.toFixed(2)).toLocaleString('en-IN')} • Pending: ₹{Number(orderKpis.pendingCommission.toFixed(2)).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Owner Payouts Pending
                </span>
                <p className="font-heading font-extrabold text-2xl text-[#134252] mt-1">
                  ₹{Number(orderKpis.pendingOwnerPayouts.toFixed(2)).toLocaleString('en-IN')}
                </p>
                <span className="text-[11px] text-slate-500">
                  97.5% net owner share awaiting settlement
                </span>
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center text-xs text-slate-500">
                No 50/50 rental orders placed yet.
              </div>
            ) : (
              orders.map((order) => {
                const addr = order.delivery_address || {};
                const busy = orderBusyId === order.id;
                const isCod = order.upfront_payment_method === 'COD';
                const totalBill = Number(order.total_amount || 0);
                const fallbackComm = calculateOrderCommission(totalBill);
                const commAmt =
                  order.commission_amount != null
                    ? Number(order.commission_amount)
                    : fallbackComm.commissionAmount;
                const ownerPayoutAmt =
                  order.owner_payout_amount != null
                    ? Number(order.owner_payout_amount)
                    : fallbackComm.ownerPayoutAmount;
                const payoutStatus = order.owner_payout_status || 'pending';
                return (
                  <article
                    key={order.id}
                    className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col gap-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                      <div>
                        <span className="font-mono text-[11px] text-slate-500">
                          Order #{order.id.slice(0, 8).toUpperCase()} • {order.rental_status}
                        </span>
                        <h2 className="font-heading font-extrabold text-base text-[#134252] mt-0.5">
                          {order.customer_name || 'Customer'} ({order.customer_email || 'N/A'})
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {addr.formatted_address || 'No address'}
                          {order.delivery_latitude != null && order.delivery_longitude != null && (
                            <a
                              href={buildGoogleMapsUrl(order.delivery_latitude, order.delivery_longitude)}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-2 text-[#28B49E] font-bold hover:underline"
                            >
                              Open Pin ↗
                            </a>
                          )}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-slate-500 block">Total</span>
                        <span className="font-heading font-extrabold text-lg text-[#134252]">
                          ₹{Number(order.total_amount || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200">
                        <span className="text-[10px] font-extrabold uppercase text-slate-500">
                          First 50% (₹{Number(order.upfront_amount || 0).toLocaleString('en-IN')})
                        </span>
                        <p className="font-bold text-[#134252] mt-1">
                          Method: {order.upfront_payment_method} • Status: {order.upfront_payment_status}
                        </p>
                        {order.upfront_utr && (
                          <p className="font-mono text-[11px] text-slate-600 mt-0.5">
                            UTR: {order.upfront_utr}
                          </p>
                        )}
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200">
                        <span className="text-[10px] font-extrabold uppercase text-slate-500">
                          Final 50% (₹{Number(order.balance_amount || 0).toLocaleString('en-IN')})
                        </span>
                        <p className="font-bold text-[#134252] mt-1">
                          Method: {order.balance_payment_method || 'Pending'} • Status: {order.balance_payment_status}
                        </p>
                        {order.balance_utr && (
                          <p className="font-mono text-[11px] text-slate-600 mt-0.5">
                            UTR: {order.balance_utr}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-semibold text-[#134252]">
                          Total Bill: <strong>₹{totalBill.toLocaleString('en-IN')}</strong>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="font-bold text-[#0F766E]">
                          Our 2.5% Cut: ₹{commAmt.toLocaleString('en-IN')}
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="font-semibold text-[#134252]">
                          Owner Payout (97.5%): <strong>₹{ownerPayoutAmt.toLocaleString('en-IN')}</strong>
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          payoutStatus === 'paid_to_owner'
                            ? 'bg-[#28B49E]/15 text-[#0F766E]'
                            : payoutStatus === 'ready_for_payout'
                            ? 'bg-[#F4A255]/25 text-[#9A5B13]'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {payoutStatus === 'paid_to_owner'
                          ? 'Owner Paid ✓'
                          : payoutStatus === 'ready_for_payout'
                          ? 'Ready for Payout'
                          : 'Payout Pending'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {order.upfront_payment_status !== 'paid' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleOrderAction(
                              order.id,
                              {
                                upfront_payment_status: 'paid',
                                upfront_paid_at: new Date().toISOString(),
                                rental_status: 'active_rental'
                              },
                              'First 50% verified! Rental is now active.'
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white text-xs font-extrabold disabled:opacity-60"
                        >
                          {isCod ? 'Mark 50% COD Collected at Doorstep' : 'Verify First 50% Paid'}
                        </button>
                      )}

                      {order.rental_status !== 'return_due' && order.rental_status !== 'completed' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleOrderAction(
                              order.id,
                              {
                                rental_status: 'return_due',
                                balance_payment_status:
                                  order.balance_payment_status === 'paid'
                                    ? 'paid'
                                    : 'due_now'
                              },
                              'Rental marked return-due & final 50% requested.'
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-[#F4A255] text-[#134252] text-xs font-extrabold disabled:opacity-60"
                        >
                          End Rental &amp; Request Final 50%
                        </button>
                      )}

                      {order.balance_payment_status !== 'paid' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleOrderAction(
                              order.id,
                              {
                                balance_payment_status: 'paid',
                                balance_paid_at: new Date().toISOString(),
                                rental_status: 'completed',
                                status: 'COMPLETED',
                                owner_payout_status:
                                  payoutStatus === 'paid_to_owner'
                                    ? 'paid_to_owner'
                                    : 'ready_for_payout'
                              },
                              'Final 50% confirmed & order completed!'
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-[#134252] hover:bg-[#195367] text-white text-xs font-extrabold disabled:opacity-60"
                        >
                          Confirm Final 50% Paid &amp; Complete Order
                        </button>
                      )}

                      {order.balance_payment_status === 'paid' && payoutStatus !== 'paid_to_owner' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleOrderAction(
                              order.id,
                              {
                                owner_payout_status: 'paid_to_owner',
                                owner_payout_paid_at: new Date().toISOString()
                              },
                              `Owner payout (₹${ownerPayoutAmt.toLocaleString('en-IN')}) marked as sent!`
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white text-xs font-extrabold disabled:opacity-60"
                        >
                          Mark Owner Payout Sent (₹{ownerPayoutAmt.toLocaleString('en-IN')})
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
        <>
        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-[#134252]/10 shadow-xs">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const count = counts[tab.id] || 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all inline-flex items-center gap-2 ${
                  active
                    ? 'bg-[#134252] text-white shadow-xs'
                    : 'text-[#134252]/75 hover:bg-[#F8FAFC]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    tab.id === 'pending_approval' && count > 0
                      ? 'bg-[#E2664B] text-white'
                      : active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-[#134252]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Queue Body */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="h-48 rounded-3xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="bg-white rounded-3xl p-8 border border-[#E2664B]/30 text-center">
            <p className="text-sm font-bold text-[#E2664B]">{error}</p>
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 border border-[#134252]/10 text-center flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#28B49E]/12 text-[#28B49E] flex items-center justify-center">
              <span className="material-symbols-outlined text-3xl">task_alt</span>
            </div>
            <h2 className="font-heading font-extrabold text-lg text-[#134252]">
              No listings in {STATUS_TABS.find((t) => t.id === activeTab)?.label}
            </h2>
            <p className="text-xs text-slate-500 max-w-md">
              New product requests submitted via /list-product will appear here automatically in real time.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {filteredListings.map((item) => {
              const photos =
                Array.isArray(item.images) && item.images.length > 0
                  ? item.images
                  : item.image_url
                  ? [item.image_url]
                  : ['/assets/images/asset_01.jpg'];
              const isBusy = busyId === item.id;
              const isRejecting = rejectingId === item.id;

              const isHighlighted = Boolean(highlightId && item.id === highlightId);

              return (
                <article
                  key={item.id}
                  id={`approval-card-${item.id}`}
                  className={`bg-white rounded-3xl overflow-hidden p-5 sm:p-6 flex flex-col lg:flex-row gap-6 transition-all ${
                    isHighlighted
                      ? 'border-2 border-[#28B49E] ring-4 ring-[#28B49E]/20 shadow-lg'
                      : 'border border-[#134252]/12 shadow-sm'
                  }`}
                >
                  {/* Photos Column (clickable to zoom) */}
                  <div className="lg:w-72 shrink-0 flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => setZoomImage({ src: photos[0], title: item.title })}
                      className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#F8FAFC] border border-slate-200 group"
                    >
                      <img
                        src={photos[0]}
                        alt={item.title}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/assets/images/asset_01.jpg';
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/60 text-white text-[10px] font-bold inline-flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px]">zoom_in</span>
                        <span>Inspect</span>
                      </span>
                    </button>

                    {photos.length > 1 && (
                      <div className="grid grid-cols-4 gap-2">
                        {photos.map((imgSrc, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setZoomImage({ src: imgSrc, title: item.title })}
                            className="aspect-square rounded-xl overflow-hidden border border-slate-200 hover:border-[#28B49E] transition-colors"
                          >
                            <img
                              src={imgSrc}
                              alt={`${item.title} ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Details & Moderation Controls */}
                  <div className="flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="px-2.5 py-0.5 rounded-md bg-[#134252] text-white text-[10px] font-extrabold uppercase tracking-wider">
                              {item.category}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-md bg-[#28B49E]/15 text-[#134252] text-[10px] font-extrabold">
                              {item.condition}
                            </span>
                            {item.listing_status === 'pending_approval' && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#F4A255]/25 text-[#9A5B13] text-[10px] font-extrabold">
                                Pending Approval
                              </span>
                            )}
                            {item.listing_status === 'approved' && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#28B49E]/20 text-[#0F766E] text-[10px] font-extrabold">
                                Live on Rentables
                              </span>
                            )}
                            {item.listing_status === 'rejected' && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#E2664B]/15 text-[#E2664B] text-[10px] font-extrabold">
                                Rejected
                              </span>
                            )}
                          </div>
                          <h2 className="font-heading font-extrabold text-xl text-[#134252]">
                            {item.title}
                          </h2>
                        </div>

                        <div className="text-right">
                          <p className="font-heading font-extrabold text-xl text-[#134252]">
                            ₹{Number(item.price_per_day || 0).toLocaleString('en-IN')}
                            <span className="text-xs font-semibold text-slate-500"> / day</span>
                          </p>
                          <p className="text-xs text-slate-500 font-semibold">
                            Deposit: ₹{Number(item.security_deposit || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>

                      {item.description && (
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-[#F8FAFC] p-3.5 rounded-2xl border border-slate-100">
                          {item.description}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="flex items-start gap-2 bg-[#F8FAFC] p-3 rounded-xl border border-slate-100">
                          <span className="material-symbols-outlined text-[18px] text-[#28B49E] mt-0.5">
                            person
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-[#134252]">
                                {item.owner_name || 'Rentables Member'}
                              </span>
                            </div>
                            <p className="text-slate-500 truncate mt-0.5">
                              {item.owner_email || 'Email on file'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 bg-[#F8FAFC] p-3 rounded-xl border border-slate-100">
                          <span className="material-symbols-outlined text-[18px] text-[#F4A255] mt-0.5">
                            location_on
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-[#134252] truncate">
                              {item.pickup_location}
                            </p>
                            <p className="text-slate-500 mt-0.5">
                              Submitted {formatSubmittedAt(item.created_at)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {item.listing_status === 'rejected' && item.rejection_reason && (
                        <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/25 text-xs text-[#9F2D18]">
                          <strong>Rejection Reason:</strong> {item.rejection_reason}
                        </div>
                      )}
                    </div>

                    {/* Inline Reject Input */}
                    {isRejecting && (
                      <div className="p-3.5 rounded-2xl bg-[#FFF5F3] border border-[#E2664B]/30 flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder='Optional reason (e.g., "Blurry product photos" or "Missing deposit details")'
                          className="flex-1 px-3.5 py-2 rounded-xl border border-[#E2664B]/30 bg-white text-xs text-[#134252] focus:outline-none focus:ring-2 focus:ring-[#E2664B]/40"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleConfirmReject(item)}
                            className="px-4 py-2 rounded-xl bg-[#E2664B] hover:bg-[#cf563c] text-white text-xs font-extrabold transition-colors disabled:opacity-60"
                          >
                            {isBusy ? 'Saving...' : 'Confirm Reject'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(null);
                              setRejectionReason('');
                            }}
                            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <Link
                        to={`/item/${item.id}`}
                        className="text-xs font-bold text-[#134252] hover:text-[#28B49E] inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                        <span>Preview Detail Page</span>
                      </Link>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {item.listing_status !== 'approved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleApprove(item)}
                            className="px-5 py-2.5 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white text-xs font-extrabold shadow-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[17px]">check_circle</span>
                            <span>{isBusy ? 'Approving...' : 'Approve & Publish'}</span>
                          </button>
                        )}

                        {item.listing_status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingId(item.id);
                              setRejectionReason('');
                            }}
                            className="px-4 py-2.5 rounded-xl border-2 border-[#E2664B] text-[#E2664B] hover:bg-[#E2664B] hover:text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[17px]">cancel</span>
                            <span>Reject</span>
                          </button>
                        )}

                        {item.listing_status === 'approved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleUnpublish(item)}
                            className="px-4 py-2.5 rounded-xl bg-[#F4A255]/20 hover:bg-[#F4A255]/35 text-[#9A5B13] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[17px]">unpublished</span>
                            <span>Unpublish</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        </>
        )}
      </div>

      {/* Photo Zoom Lightbox */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100">
              <p className="font-heading font-bold text-sm text-[#134252] truncate">
                {zoomImage.title}
              </p>
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-600"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="bg-[#0F172A] flex items-center justify-center max-h-[75vh]">
              <img
                src={zoomImage.src}
                alt={zoomImage.title}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
