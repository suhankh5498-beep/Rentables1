import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { RentablesAPI } from '../api/client';
import { useRentables, CATEGORIES } from '../context/RentablesContext';
import { useAuth } from '../context/AuthContext';
import {
  fetchMyGearListings,
  resubmitGearListing,
  deleteGearListing,
  subscribeToGearListings
} from '../services/gearService';
import { fetchOwnerOrders, subscribeToOrders } from '../services/orderService';
import { calculateOrderCommission } from '../lib/commission';

const PIPELINE_STEPS = [
  { key: 'PENDING_APPROVAL', label: 'Request Sent' },
  { key: 'APPROVED_PICKUP_SCHEDULED', label: 'Courier Scheduled' },
  { key: 'PICKED_UP_INSPECTING', label: 'Picked Up & Inspecting' },
  { key: 'LIVE', label: 'Live on Storefront' }
];

function getStepIndex(status) {
  if (status === 'PENDING_APPROVAL') return 0;
  if (status === 'APPROVED_PICKUP_SCHEDULED') return 1;
  if (status === 'PICKED_UP_INSPECTING') return 2;
  if (status === 'LIVE') return 3;
  return -1;
}

export default function OwnerHubPage() {
  const { authenticated, user, login, refreshState, showToast } = useRentables();
  const { user: authUser, isAdmin } = useAuth();

  const [myListings, setMyListings] = useState([]);
  const [loadingMine, setLoadingMine] = useState(false);

  const [myGearListings, setMyGearListings] = useState([]);
  const [loadingGearMine, setLoadingGearMine] = useState(false);
  const [editingGear, setEditingGear] = useState(null);
  const [savingResubmit, setSavingResubmit] = useState(false);

  const [ownerOrders, setOwnerOrders] = useState([]);
  const [loadingOwnerOrders, setLoadingOwnerOrders] = useState(false);

  // Auth inline sign-in form state
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Stage 1 Listing Request Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('cameras');
  const [description, setDescription] = useState('');
  const [conditionNotes, setConditionNotes] = useState('');
  const [images, setImages] = useState([]);
  const [photoUrlInput, setPhotoUrlInput] = useState('');

  const [dailyRate, setDailyRate] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('0');

  const [ownerDisplayName, setOwnerDisplayName] = useState('');
  const [ownerCityArea, setOwnerCityArea] = useState('');
  const [pickupFullAddress, setPickupFullAddress] = useState('');
  const [pickupPincode, setPickupPincode] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [preferredPickupDate, setPreferredPickupDate] = useState(() => {
    const tmr = new Date(Date.now() + 86400000);
    return tmr.toISOString().slice(0, 10);
  });
  const [preferredPickupSlot, setPreferredPickupSlot] = useState('10:00 AM - 01:00 PM');
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittedConfirmation, setSubmittedConfirmation] = useState(null);

  const loadMine = useCallback(async () => {
    if (!authenticated) {
      setMyListings([]);
      return;
    }
    setLoadingMine(true);
    try {
      const res = await RentablesAPI.getMyListings();
      setMyListings(res.listings || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMine(false);
    }
  }, [authenticated]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const loadMyGear = useCallback(async () => {
    if (!authUser?.id) {
      setMyGearListings([]);
      return;
    }
    setLoadingGearMine(true);
    try {
      const rows = await fetchMyGearListings(authUser.id);
      setMyGearListings(rows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingGearMine(false);
    }
  }, [authUser?.id]);

  const loadOwnerEarnings = useCallback(async () => {
    if (!authUser?.id) {
      setOwnerOrders([]);
      return;
    }
    setLoadingOwnerOrders(true);
    try {
      const rows = await fetchOwnerOrders(authUser.id);
      setOwnerOrders(rows);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingOwnerOrders(false);
    }
  }, [authUser?.id]);

  useEffect(() => {
    void loadMyGear();
    void loadOwnerEarnings();
    if (!authUser?.id) return undefined;
    const unsub = subscribeToGearListings(() => {
      void loadMyGear();
    });
    const unsubOrders = subscribeToOrders(() => {
      void loadOwnerEarnings();
    });
    return () => {
      unsub();
      unsubOrders();
    };
  }, [authUser?.id, loadMyGear, loadOwnerEarnings]);

  const handleResubmitSubmit = async (e) => {
    e.preventDefault();
    if (!editingGear || !authUser?.id) return;
    setSavingResubmit(true);
    try {
      const updated = await resubmitGearListing(editingGear.id, authUser.id, editingGear);
      setMyGearListings((prev) =>
        prev.map((row) => (row.id === editingGear.id ? updated : row))
      );
      setEditingGear(null);
      showToast('Listing updated and resubmitted for Admin approval!', 'success');
    } catch (err) {
      showToast(err?.message || 'Unable to resubmit listing.', 'error');
    } finally {
      setSavingResubmit(false);
    }
  };

  const handleDeleteMyGear = async (gear) => {
    if (!authUser?.id) return;
    try {
      await deleteGearListing(gear.id, authUser.id);
      setMyGearListings((prev) => prev.filter((row) => row.id !== gear.id));
      showToast(`Removed "${gear.title}".`, 'info');
    } catch (err) {
      showToast(err?.message || 'Unable to delete listing.', 'error');
    }
  };

  useEffect(() => {
    if (authenticated && user) {
      setOwnerDisplayName((prev) => prev || user.name || '');
      setOwnerCityArea((prev) => prev || user.location || '');
      setOwnerPhone((prev) => prev || user.phone || '');
    }
  }, [authenticated, user]);

  const handleInlineLogin = async (e) => {
    e.preventDefault();
    if (!authName.trim() || !authEmail.trim()) {
      return showToast('Name and email are required.', 'error');
    }
    setAuthBusy(true);
    try {
      await login({
        name: authName.trim(),
        email: authEmail.trim(),
        phone: authPhone.trim()
      });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (images.length + files.length > 5) {
      showToast('Maximum 5 photos allowed per listing request.', 'error');
      return;
    }
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImages((prev) => (prev.length < 5 ? [...prev, reader.result] : prev));
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleAddPhotoUrl = () => {
    const url = photoUrlInput.trim();
    if (!url) return;
    if (images.length >= 5) {
      return showToast('Maximum 5 photos reached.', 'error');
    }
    setImages((prev) => [...prev, url]);
    setPhotoUrlInput('');
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (images.length === 0) {
      return showToast('Please add at least 1 product photo.', 'error');
    }
    if (!consent) {
      return showToast('Please confirm ownership & courier inspection consent.', 'error');
    }
    setSubmitting(true);
    try {
      const res = await RentablesAPI.submitListingRequest({
        title: title.trim(),
        category,
        description: description.trim(),
        condition_notes: conditionNotes.trim(),
        images,
        daily_rate: Number(dailyRate),
        security_deposit: Number(securityDeposit || 0),
        owner_display_name: ownerDisplayName.trim(),
        owner_city_area: ownerCityArea.trim(),
        pickup_full_address: pickupFullAddress.trim(),
        pickup_pincode: pickupPincode.trim(),
        owner_phone: ownerPhone.trim(),
        preferred_pickup_date: preferredPickupDate,
        preferred_pickup_slot: preferredPickupSlot,
        consent
      });

      setSubmittedConfirmation({
        listing: res.listing,
        admin_email_sent: res.admin_email_sent,
        admin_email_error: res.admin_email_error
      });
      setTitle('');
      setDescription('');
      setConditionNotes('');
      setImages([]);
      setDailyRate('');
      setPickupFullAddress('');
      setPickupPincode('');
      setConsent(false);
      await loadMine();
      await refreshState();
      showToast('Stage 1 listing request submitted! Check status tracker.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const upfrontPreview = Math.round((Number(dailyRate) || 0) * 0.5);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full flex-1 flex flex-col gap-8">
      {/* Banner Header */}
      <section className="bg-[#14505C] text-[#FAF5EC] rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div>
          <span className="px-3 py-1 rounded-full bg-[#F2B134] text-[#1E2A2F] text-[10px] font-extrabold uppercase tracking-wider">
            Two-Stage Owner Pipeline
          </span>
          <h1 className="font-heading font-extrabold text-2xl sm:text-3xl mt-3">
            List Your Product & Track Courier Approval
          </h1>
          <p className="text-xs sm:text-sm text-[#FAF5EC]/80 mt-1 max-w-2xl">
            Stage 1: Submit privately (Gmail alert sent to RENTABLES). Stage 2: Admin schedules courier pickup & inspection before publishing LIVE with your public owner badge.
          </p>
        </div>
        <div className="bg-white/10 rounded-2xl p-4 border border-white/15 text-xs shrink-0">
          <div className="text-[#FAF5EC]/75 font-semibold">KYC Verification Status</div>
          <div className="font-extrabold text-sm mt-0.5 flex items-center gap-1.5">
            {user?.kycVerified ? (
              <>
                <span className="material-symbols-outlined text-[16px] text-[#8CD843]">
                  verified_user
                </span>
                <span className="text-[#8CD843]">Verified Owner</span>
              </>
            ) : (
              <Link to="/kyc" className="text-[#F2B134] hover:underline">
                Verify Aadhaar KYC →
              </Link>
            )}
          </div>
          {isAdmin && (
            <Link
              to="/admin/approvals"
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4A255] hover:bg-[#e59243] text-[#134252] text-[11px] font-extrabold transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">verified_user</span>
              <span>Open Admin Approvals →</span>
            </Link>
          )}
        </div>
      </section>

      {/* Supabase "My Listings" Section (Approval Status + Edit & Resubmit) */}
      {authUser && (
        <section
          id="my-listings"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-[#134252]/12 shadow-sm flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-extrabold text-xl text-[#134252]">
                My Listings
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Track approval status for gear submitted via /list-product.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadMyGear()}
                className="px-3 py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-[#134252] text-xs font-bold inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                <span>Refresh</span>
              </button>
              <Link
                to="/list-product"
                className="px-4 py-2 rounded-xl bg-[#134252] hover:bg-[#195367] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                <span>List New Product</span>
              </Link>
            </div>
          </div>

          {loadingGearMine ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div key={n} className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : myGearListings.length === 0 ? (
            <div className="rounded-2xl bg-[#F8FAFC] border border-dashed border-slate-300 p-8 text-center flex flex-col items-center gap-2.5">
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                You haven&apos;t submitted any products via List a Product yet.
              </p>
              <Link
                to="/list-product"
                className="px-4 py-2 rounded-xl bg-[#28B49E] text-white text-xs font-extrabold"
              >
                List Your First Product
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myGearListings.map((gear) => {
                const thumb =
                  (Array.isArray(gear.images) && gear.images[0]) ||
                  gear.image_url ||
                  '/assets/images/asset_01.jpg';
                const status = gear.listing_status || 'pending_approval';
                const isEditingThis = editingGear?.id === gear.id;

                return (
                  <article
                    key={gear.id}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start gap-3.5">
                      <img
                        src={thumb}
                        alt={gear.title}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/assets/images/asset_01.jpg';
                        }}
                        className="w-20 h-20 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-heading font-extrabold text-sm text-[#134252] truncate">
                            {gear.title}
                          </h3>
                          {status === 'approved' ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#28B49E]/20 text-[#0F766E] text-[10px] font-extrabold shrink-0">
                              Live on Rentables
                            </span>
                          ) : status === 'rejected' ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#E2664B]/15 text-[#E2664B] text-[10px] font-extrabold shrink-0">
                              Rejected
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F4A255]/25 text-[#9A5B13] text-[10px] font-extrabold shrink-0">
                              Pending Approval
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {status === 'approved'
                            ? 'Approved and visible to renters'
                            : status === 'rejected'
                            ? 'Needs changes before publishing'
                            : 'Waiting for admin review'}
                        </p>

                        <p className="font-heading font-extrabold text-sm text-[#134252] mt-1.5">
                          ₹{Number(gear.price_per_day || 0).toLocaleString('en-IN')}/day
                          <span className="text-[11px] font-semibold text-slate-500 ml-2">
                            • {gear.category}
                          </span>
                        </p>
                      </div>
                    </div>

                    {status === 'rejected' && (
                      <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/25 text-xs text-[#9F2D18]">
                        <strong>Admin Feedback:</strong>{' '}
                        {gear.rejection_reason || 'Please review details and resubmit.'}
                      </div>
                    )}

                    {isEditingThis ? (
                      <form
                        onSubmit={handleResubmitSubmit}
                        className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col gap-2.5 text-xs"
                      >
                        <input
                          type="text"
                          required
                          value={editingGear.title}
                          onChange={(e) =>
                            setEditingGear((prev) => ({ ...prev, title: e.target.value }))
                          }
                          placeholder="Product title"
                          className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#134252]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            min="1"
                            required
                            value={editingGear.price_per_day}
                            onChange={(e) =>
                              setEditingGear((prev) => ({
                                ...prev,
                                price_per_day: e.target.value
                              }))
                            }
                            placeholder="Daily rent (₹)"
                            className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                          />
                          <input
                            type="number"
                            min="0"
                            value={editingGear.security_deposit || 0}
                            onChange={(e) =>
                              setEditingGear((prev) => ({
                                ...prev,
                                security_deposit: e.target.value
                              }))
                            }
                            placeholder="Deposit (₹)"
                            className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={editingGear.description || ''}
                          onChange={(e) =>
                            setEditingGear((prev) => ({ ...prev, description: e.target.value }))
                          }
                          placeholder="Updated description..."
                          className="px-3 py-2 rounded-lg border border-slate-200 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={savingResubmit}
                            className="px-3.5 py-2 rounded-lg bg-[#28B49E] hover:bg-[#219986] text-white font-extrabold text-xs disabled:opacity-60"
                          >
                            {savingResubmit ? 'Resubmitting...' : 'Save & Resubmit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGear(null)}
                            className="px-3 py-2 rounded-lg bg-slate-100 text-slate-600 font-bold text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                        <div className="flex items-center gap-2">
                          {status === 'approved' && (
                            <Link
                              to={`/item/${gear.id}`}
                              className="px-3 py-1.5 rounded-lg bg-[#28B49E] text-white text-[11px] font-extrabold"
                            >
                              View Live Listing →
                            </Link>
                          )}
                          {status === 'rejected' && (
                            <button
                              type="button"
                              onClick={() => setEditingGear({ ...gear })}
                              className="px-3 py-1.5 rounded-lg bg-[#134252] hover:bg-[#195367] text-white text-[11px] font-extrabold"
                            >
                              Edit &amp; Resubmit
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMyGear(gear)}
                          className="px-2.5 py-1.5 rounded-lg text-[#E2664B] hover:bg-[#E2664B]/10 text-[11px] font-bold"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Seller Earnings & 97.5% Payout Breakdown */}
      {authUser && (
        <section
          id="seller-earnings"
          className="bg-white rounded-3xl p-6 sm:p-8 border border-[#134252]/12 shadow-sm flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-extrabold text-xl text-[#134252]">
                Seller Earnings &amp; Payouts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rentables retains a flat 2.5% platform fee; you receive 97.5% of every rental bill.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOwnerEarnings()}
              className="px-3 py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-[#134252] text-xs font-bold inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Refresh</span>
            </button>
          </div>

          {loadingOwnerOrders ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div key={n} className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : ownerOrders.length === 0 ? (
            <div className="rounded-2xl bg-[#F8FAFC] border border-dashed border-slate-300 p-8 text-center">
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                No bookings on your listed gear yet. Once renters book your gear, your 97.5% payout breakdown will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ownerOrders.map((order) => {
                const totalBill = Number(order.total_amount || 0);
                const fallback = calculateOrderCommission(totalBill);
                const commissionAmt =
                  order.commission_amount != null
                    ? Number(order.commission_amount)
                    : fallback.commissionAmount;
                const payoutAmt =
                  order.owner_payout_amount != null
                    ? Number(order.owner_payout_amount)
                    : fallback.ownerPayoutAmount;
                const payoutStatus = order.owner_payout_status || 'pending';
                const statusBadge =
                  payoutStatus === 'paid_to_owner'
                    ? { label: 'Paid ✓', cls: 'bg-[#28B49E]/15 text-[#0F766E]' }
                    : payoutStatus === 'ready_for_payout'
                    ? { label: 'Ready for Payout', cls: 'bg-[#F4A255]/25 text-[#9A5B13]' }
                    : { label: 'Pending', cls: 'bg-slate-200 text-slate-700' };

                const firstTitle =
                  (Array.isArray(order.items) && order.items[0]?.title) ||
                  `Order #${order.id.slice(0, 8).toUpperCase()}`;

                return (
                  <article
                    key={order.id}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] text-slate-500">
                          #{order.id.slice(0, 8).toUpperCase()} • {order.rental_days || 1}d rental
                        </span>
                        <h3 className="font-heading font-extrabold text-sm text-[#134252] truncate">
                          {firstTitle}
                        </h3>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${statusBadge.cls}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-3 text-xs space-y-1.5">
                      <div className="flex justify-between text-slate-600">
                        <span>Total Rental Bill:</span>
                        <span className="font-bold text-[#134252]">
                          ₹{totalBill.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#E2664B]">
                        <span>Rentables Commission (2.5%):</span>
                        <span className="font-bold">
                          -₹{commissionAmt.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-slate-100 font-heading font-extrabold text-sm text-[#28B49E]">
                        <span>Your Net Payout (97.5%):</span>
                        <span>₹{payoutAmt.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Auth Gate or Form + Tracker */}
      {!authenticated ? (
        <section className="bg-white rounded-3xl p-8 border border-[#14505C]/15 shadow-sm max-w-xl mx-auto w-full">
          <h2 className="font-heading font-extrabold text-xl text-[#1E2A2F]">
            Sign In to Submit a Listing Request
          </h2>
          <p className="text-xs text-[#1E2A2F]/65 mt-1 mb-5">
            Login is required so your verified owner identity is securely attached to your request.
          </p>
          <form onSubmit={handleInlineLogin} className="flex flex-col gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#14505C] uppercase text-[10px] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={authName}
                onChange={(e) => setAuthName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
              />
            </div>
            <div>
              <label className="block font-bold text-[#14505C] uppercase text-[10px] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
              />
            </div>
            <div>
              <label className="block font-bold text-[#14505C] uppercase text-[10px] mb-1">
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                value={authPhone}
                onChange={(e) => setAuthPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-3.5 rounded-full bg-[#14505C] text-[#FAF5EC] font-extrabold text-sm"
            >
              {authBusy ? 'Signing In...' : 'Sign In & Continue →'}
            </button>
          </form>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 7 Cols: Stage 1 Form or Confirmation */}
          <section className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-[#14505C]/15 shadow-sm">
            {submittedConfirmation ? (
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-[#8CD843]/20 text-[#14505C] flex items-center justify-center">
                    <span className="material-symbols-outlined text-3xl text-[#8CD843]">
                      mark_email_read
                    </span>
                  </div>
                  <div>
                    <h2 className="font-heading font-extrabold text-xl text-[#1E2A2F]">
                      Listing Request Submitted!
                    </h2>
                    <p className="text-xs text-[#1E2A2F]/70">
                      Status: <strong>PENDING_APPROVAL</strong> (Private until courier pickup & inspection pass)
                    </p>
                  </div>
                </div>

                <div
                  className={`p-4 rounded-2xl border text-xs ${
                    submittedConfirmation.admin_email_sent
                      ? 'bg-[#8CD843]/15 border-[#8CD843]/40 text-[#14505C]'
                      : 'bg-[#F2B134]/15 border-[#F2B134] text-[#1E2A2F]'
                  }`}
                >
                  {submittedConfirmation.admin_email_sent ? (
                    <span className="font-bold">
                      ✓ Automated Gmail approval alert dispatched to RENTABLES admin inbox.
                    </span>
                  ) : (
                    <span>
                      <strong>Saved safely in database.</strong> Note: Gmail alert was skipped or failed (
                      {submittedConfirmation.admin_email_error || 'SMTP credentials not set'}). Admin can resend from `/admin/listings`.
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px] font-bold">
                  {PIPELINE_STEPS.map((s, idx) => (
                    <div
                      key={s.key}
                      className={`p-3 rounded-xl border ${
                        idx === 0
                          ? 'bg-[#14505C] text-[#FAF5EC] border-[#14505C]'
                          : 'bg-[#FAF5EC] text-[#1E2A2F]/50 border-[#14505C]/10'
                      }`}
                    >
                      <span className="block text-[10px] opacity-75">Stage {idx + 1}</span>
                      <span>{s.label}</span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setSubmittedConfirmation(null)}
                  className="w-full py-3 rounded-full bg-[#14505C] text-[#FAF5EC] font-extrabold text-xs"
                >
                  + Submit Another Product
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitRequest} className="flex flex-col gap-6 text-xs">
                <div className="pb-3 border-b border-[#14505C]/10">
                  <h2 className="font-heading font-extrabold text-lg text-[#1E2A2F]">
                    Stage 1: Submit Product for Review & Courier Pickup
                  </h2>
                  <p className="text-[11px] text-[#1E2A2F]/65 mt-0.5">
                    Fields marked Private will never appear on the public marketplace.
                  </p>
                </div>

                {/* Section A: Product Details & Photos */}
                <div className="flex flex-col gap-4">
                  <h3 className="font-heading font-bold text-sm text-[#14505C]">
                    1. Product Details & Photos
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                        Product Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Sony Alpha A7 IV Mirrorless"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                        Category *
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm font-semibold"
                      >
                        {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                      Description & Included Accessories
                    </label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Battery count, memory card, bag, cables, lens specs..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                      Condition Notes
                    </label>
                    <input
                      type="text"
                      value={conditionNotes}
                      onChange={(e) => setConditionNotes(e.target.value)}
                      placeholder="e.g. Mint condition, shutter count 4k, zero scratches"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                      Photos (1–5 Required) *
                    </label>
                    <div className="flex flex-wrap gap-2 items-center">
                      <label className="px-4 py-2 rounded-xl bg-[#14505C] text-[#FAF5EC] font-bold cursor-pointer hover:bg-[#0f3f49]">
                        Upload Files
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="url"
                        value={photoUrlInput}
                        onChange={(e) => setPhotoUrlInput(e.target.value)}
                        placeholder="Or paste image URL..."
                        className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20"
                      />
                      <button
                        type="button"
                        onClick={handleAddPhotoUrl}
                        className="px-3.5 py-2 rounded-xl bg-[#F2B134] text-[#1E2A2F] font-extrabold"
                      >
                        Add URL
                      </button>
                    </div>

                    {images.length > 0 && (
                      <div className="flex flex-wrap gap-2.5 mt-3">
                        {images.map((src, idx) => (
                          <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#14505C]/20">
                            <img src={src} alt="" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#D9674A] text-white text-[11px] font-bold flex items-center justify-center"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Section B: Pricing */}
                <div className="flex flex-col gap-3 pt-4 border-t border-[#14505C]/10">
                  <h3 className="font-heading font-bold text-sm text-[#14505C]">
                    2. Rental Pricing
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                        Daily Rate (₹) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={dailyRate}
                        onChange={(e) => setDailyRate(e.target.value)}
                        placeholder="499"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm font-bold"
                      />
                      <span className="text-[11px] text-[#14505C] font-semibold mt-1 block">
                        Renter pays ₹{upfrontPreview} upfront (50% split)
                      </span>
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                        Security Deposit (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={securityDeposit}
                        onChange={(e) => setSecurityDeposit(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* Section C: Public Identity vs Private Courier Pickup */}
                <div className="flex flex-col gap-3 pt-4 border-t border-[#14505C]/10">
                  <h3 className="font-heading font-bold text-sm text-[#14505C]">
                    3. Public Owner Identity & Private Courier Pickup
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                        Public Display Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={ownerDisplayName}
                        onChange={(e) => setOwnerDisplayName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                        Public Locality / City Area *
                      </label>
                      <input
                        type="text"
                        required
                        value={ownerCityArea}
                        onChange={(e) => setOwnerCityArea(e.target.value)}
                        placeholder="e.g. Indiranagar, Bengaluru"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/20 text-sm"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#D9674A]/30 flex flex-col gap-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#D9674A]">
                      <span className="material-symbols-outlined text-[15px]">lock</span>
                      PRIVATE LOGISTICS (Used strictly by RENTABLES Courier & Admin)
                    </div>

                    <div>
                      <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                        Full Doorstep Pickup Address *
                      </label>
                      <input
                        type="text"
                        required
                        value={pickupFullAddress}
                        onChange={(e) => setPickupFullAddress(e.target.value)}
                        placeholder="Flat/House No., Street, Landmark..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                          6-Digit Pincode *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={pickupPincode}
                          onChange={(e) => setPickupPincode(e.target.value)}
                          placeholder="560038"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                          Owner Mobile Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={ownerPhone}
                          onChange={(e) => setOwnerPhone(e.target.value)}
                          placeholder="9876543210"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                          Preferred Pickup Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={preferredPickupDate}
                          onChange={(e) => setPreferredPickupDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                          Preferred Time Slot *
                        </label>
                        <select
                          value={preferredPickupSlot}
                          onChange={(e) => setPreferredPickupSlot(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm font-semibold"
                        >
                          <option value="10:00 AM - 01:00 PM">10:00 AM - 01:00 PM</option>
                          <option value="02:00 PM - 06:00 PM">02:00 PM - 06:00 PM</option>
                          <option value="06:00 PM - 09:00 PM">06:00 PM - 09:00 PM</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Consent */}
                <label className="flex items-start gap-2.5 cursor-pointer bg-[#FAF5EC] p-3.5 rounded-2xl border border-[#14505C]/15">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#14505C]"
                  />
                  <span className="text-xs text-[#1E2A2F]">
                    I confirm I legally own this gear and consent to RENTABLES reviewing my request, scheduling a courier pickup, inspecting the item, and displaying my public display name once LIVE.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-full bg-[#14505C] hover:bg-[#0f3f49] disabled:opacity-50 text-[#FAF5EC] font-extrabold text-sm shadow-md transition-colors"
                >
                  {submitting
                    ? 'Submitting Request & Sending Gmail Alert...'
                    : 'Submit Listing Request (Stage 1) →'}
                </button>
              </form>
            )}
          </section>

          {/* Right 5 Cols: My Listings Tracker */}
          <section className="lg:col-span-5 flex flex-col gap-4">
            <div className="bg-white rounded-3xl p-6 border border-[#14505C]/15 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading font-extrabold text-lg text-[#1E2A2F]">
                    My Listing Requests ({myListings.length})
                  </h2>
                  <p className="text-[11px] text-[#1E2A2F]/65">
                    Real-time Stage 1 → Stage 2 courier progress
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadMine}
                  className="p-2 rounded-xl bg-[#FAF5EC] hover:bg-[#EFE7D6] text-[#14505C]"
                  title="Refresh"
                >
                  <span className="material-symbols-outlined text-[18px]">refresh</span>
                </button>
              </div>

              {loadingMine ? (
                <p className="text-xs text-[#14505C] font-semibold">Loading your listings...</p>
              ) : myListings.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#FAF5EC] text-center text-xs text-[#1E2A2F]/65">
                  You haven't submitted any gear requests yet. Use the form on the left to submit your first item.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {myListings.map((item) => {
                    const stepIdx = getStepIndex(item.status);
                    const isRejected = item.status === 'REJECTED';
                    return (
                      <article
                        key={item.id}
                        className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#14505C]/12 flex flex-col gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={item.imageUrl || item.images?.[0] || '/assets/rentables-logo.png'}
                            alt={item.title}
                            className="w-14 h-14 rounded-xl object-cover shrink-0 bg-white"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-bold text-xs text-[#1E2A2F] truncate">
                                {item.title}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${
                                  item.status === 'LIVE'
                                    ? 'bg-[#8CD843]/25 text-[#14505C]'
                                    : isRejected
                                    ? 'bg-[#D9674A]/20 text-[#D9674A]'
                                    : 'bg-[#F2B134]/25 text-[#1E2A2F]'
                                }`}
                              >
                                {item.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#1E2A2F]/65 mt-0.5">
                              ₹{item.daily_rate}/day • Pickup: {item.preferred_pickup_date} ({item.preferred_pickup_slot})
                            </p>
                          </div>
                        </div>

                        {!isRejected ? (
                          <div className="grid grid-cols-4 gap-1 text-[9px] font-bold">
                            {PIPELINE_STEPS.map((st, idx) => (
                              <div
                                key={st.key}
                                className={`px-1.5 py-1 rounded-md text-center truncate ${
                                  idx <= stepIdx
                                    ? 'bg-[#14505C] text-[#FAF5EC]'
                                    : 'bg-white text-[#1E2A2F]/40'
                                }`}
                              >
                                {st.label}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-[#D9674A]/15 text-[#D9674A] text-[11px] font-semibold">
                            Rejection Reason: {item.rejection_reason || 'No reason provided'}
                          </div>
                        )}

                        {item.courier_partner && (
                          <div className="text-[11px] text-[#14505C] font-semibold bg-white px-3 py-2 rounded-xl border border-[#14505C]/10">
                            🚚 Courier: <strong>{item.courier_partner}</strong> • Tracking:{' '}
                            <span className="font-mono">{item.courier_tracking_id}</span>
                          </div>
                        )}

                        {item.status === 'LIVE' && (
                          <Link
                            to={`/item/${item.id}`}
                            className="text-center py-2 rounded-xl bg-[#8CD843] text-[#1E2A2F] text-[11px] font-extrabold"
                          >
                            View Public Live Listing →
                          </Link>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
