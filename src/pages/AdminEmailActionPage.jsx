import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

function formatDecisionTime(iso) {
  if (!iso) return 'recently';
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

export default function AdminEmailActionPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const initialAction = (searchParams.get('action') || 'approve').toLowerCase() === 'reject'
    ? 'reject'
    : 'approve';

  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedResult, setConfirmedResult] = useState(null);

  useEffect(() => {
    let active = true;
    if (!token) {
      setErrorMsg('Missing approval token in URL.');
      setLoading(false);
      return undefined;
    }

    fetch(`/api/listings/email-action/preview?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok && !data.tokenStatus) {
          setErrorMsg(data.error || 'Unable to verify approval link.');
        } else {
          setPreview(data);
          if (!data.ok && data.error) {
            setErrorMsg(data.error);
          }
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err?.message || 'Unable to reach server.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleConfirm = async (actionToRun) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/listings/email-action/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          action: actionToRun,
          rejectionReason: actionToRun === 'reject' ? rejectionReason.trim() : ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Unable to complete approval action.');
      }
      setConfirmedResult(data);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to confirm action.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 max-w-md w-full text-center shadow-sm">
          <div className="w-10 h-10 mx-auto border-4 border-[#28B49E]/25 border-t-[#28B49E] rounded-full animate-spin mb-4" />
          <h1 className="font-heading font-extrabold text-lg text-[#134252]">
            Verifying Approval Link...
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Read-only check in progress. No changes have been made yet.
          </p>
        </div>
      </main>
    );
  }

  const listing = confirmedResult?.listing || preview?.listing || null;
  const thumb =
    (Array.isArray(listing?.images) && listing.images[0]) ||
    listing?.image_url ||
    '/assets/images/asset_01.jpg';

  // Already decided (Dual-admin conflict or page refresh after confirm)
  if (
    preview?.tokenStatus === 'used' ||
    confirmedResult?.alreadyDecided
  ) {
    const decision = confirmedResult?.decision || preview?.decision || listing?.listing_status || 'approved';
    const decidedAt = confirmedResult?.decidedAt || preview?.decidedAt;
    const isApproved = decision === 'approved';

    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4 py-10">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-7 sm:p-9 max-w-lg w-full text-center flex flex-col items-center gap-4">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
              isApproved ? 'bg-[#28B49E]/15 text-[#28B49E]' : 'bg-[#E2664B]/15 text-[#E2664B]'
            }`}
          >
            <span className="material-symbols-outlined text-3xl">
              {isApproved ? 'verified' : 'cancel'}
            </span>
          </div>
          <h1 className="font-heading font-extrabold text-2xl text-[#134252]">
            Already {isApproved ? 'Approved' : 'Rejected'} on {formatDecisionTime(decidedAt)}
          </h1>
          {listing && (
            <p className="text-xs sm:text-sm text-slate-600">
              <strong>{listing.title}</strong> has already been moderated. No duplicate action was taken.
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3 w-full pt-2">
            <Link
              to="/"
              className="px-5 py-3 rounded-xl bg-[#134252] text-white text-xs font-extrabold"
            >
              View Storefront →
            </Link>
            <Link
              to="/admin/approvals"
              className="px-5 py-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[#134252] text-xs font-extrabold"
            >
              Open Admin Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // Confirmed right now
  if (confirmedResult?.ok) {
    const isApproved = confirmedResult.status === 'approved';
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4 py-10">
        <div className="bg-white rounded-3xl border border-[#28B49E]/35 shadow-lg p-7 sm:p-9 max-w-lg w-full text-center flex flex-col items-center gap-4">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center ${
              isApproved ? 'bg-[#28B49E]/15 text-[#28B49E]' : 'bg-[#E2664B]/15 text-[#E2664B]'
            }`}
          >
            <span className="material-symbols-outlined text-4xl">
              {isApproved ? 'check_circle' : 'block'}
            </span>
          </div>
          <h1 className="font-heading font-extrabold text-2xl text-[#134252]">
            {isApproved
              ? 'Product Approved & Live on Rentables ✓'
              : 'Listing Request Rejected'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {isApproved
              ? `"${listing?.title}" is now published on the Homepage, Search, and Category feeds.`
              : `"${listing?.title}" remains hidden from the storefront and the seller can edit & resubmit it.`}
          </p>
          <div className="flex flex-wrap justify-center gap-3 w-full pt-2">
            <Link
              to="/"
              className="px-6 py-3 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white text-xs sm:text-sm font-extrabold"
            >
              View on Homepage →
            </Link>
            <Link
              to="/admin/approvals"
              className="px-5 py-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[#134252] text-xs sm:text-sm font-extrabold"
            >
              Admin Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // Invalid / Expired / Unconfigured
  if (errorMsg || !listing || preview?.tokenStatus !== 'valid') {
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4 py-10">
        <div className="bg-white rounded-3xl border border-[#E2664B]/30 shadow-lg p-8 max-w-md w-full text-center flex flex-col items-center gap-4">
          <span className="material-symbols-outlined text-4xl text-[#E2664B]">link_off</span>
          <h1 className="font-heading font-extrabold text-xl text-[#134252]">
            {preview?.tokenStatus === 'expired' ? 'Approval Link Expired' : 'Invalid Approval Link'}
          </h1>
          <p className="text-xs text-slate-600">
            {errorMsg || 'Please open the Admin Approvals dashboard to review pending listings.'}
          </p>
          <Link
            to="/admin/approvals"
            className="px-6 py-3 rounded-xl bg-[#134252] text-white text-xs font-extrabold"
          >
            Go to Admin Approvals →
          </Link>
        </div>
      </main>
    );
  }

  const isApproveFlow = initialAction === 'approve';

  return (
    <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4 py-10">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-xl w-full overflow-hidden">
        <div className="bg-[#134252] text-white px-6 py-5 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#28B49E]">
              1-Tap Email Moderation
            </span>
            <h1 className="font-heading font-extrabold text-xl mt-0.5">
              {isApproveFlow ? 'Confirm Product Approval' : 'Confirm Listing Rejection'}
            </h1>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold uppercase ${
              isApproveFlow ? 'bg-[#28B49E] text-white' : 'bg-[#E2664B] text-white'
            }`}
          >
            {isApproveFlow ? 'Approve' : 'Reject'}
          </span>
        </div>

        <div className="p-6 flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row gap-4 bg-[#F8FAFC] p-4 rounded-2xl border border-slate-200">
            <img
              src={thumb}
              alt={listing.title}
              className="w-full sm:w-32 h-32 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
            />
            <div className="flex-1 min-w-0 text-xs space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#28B49E]">
                {listing.category} • {listing.condition}
              </span>
              <h2 className="font-heading font-extrabold text-lg text-[#134252] truncate">
                {listing.title}
              </h2>
              <p className="font-heading font-extrabold text-base text-[#134252]">
                ₹{Number(listing.price_per_day || 0).toLocaleString('en-IN')}/day
                {Number(listing.security_deposit) > 0 && (
                  <span className="text-xs font-semibold text-slate-500 ml-2">
                    • Deposit ₹{Number(listing.security_deposit).toLocaleString('en-IN')}
                  </span>
                )}
              </p>
              <p className="text-slate-600 truncate">
                Seller: <strong>{listing.owner_name || 'Member'}</strong> ({listing.owner_email || 'N/A'})
              </p>
              <p className="text-slate-500 truncate">Pickup: {listing.pickup_location}</p>
            </div>
          </div>

          {!isApproveFlow && (
            <div>
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134252] mb-1.5">
                Rejection Reason (Optional)
              </label>
              <input
                type="text"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder='e.g. "Blurry photos" or "Missing deposit details"'
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:border-[#E2664B]"
              />
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/30 text-xs font-bold text-[#9F2D18]">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirm(initialAction)}
              className={`flex-1 py-3.5 px-5 rounded-xl text-white font-extrabold text-sm transition-colors disabled:opacity-60 ${
                isApproveFlow
                  ? 'bg-[#28B49E] hover:bg-[#219986]'
                  : 'bg-[#E2664B] hover:bg-[#cf563c]'
              }`}
            >
              {submitting
                ? 'Processing...'
                : isApproveFlow
                ? 'Confirm & Publish to Rentables'
                : 'Confirm Rejection'}
            </button>
            <Link
              to="/admin/approvals"
              className="py-3.5 px-5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-[#134252] font-extrabold text-xs text-center flex items-center justify-center"
            >
              Open Dashboard
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
