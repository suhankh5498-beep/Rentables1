import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { RentablesAPI } from '../api/client';
import { useRentables } from '../context/RentablesContext';
import { useAuth, ADMIN_EMAILS } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

const STATUS_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { key: 'APPROVED_PICKUP_SCHEDULED', label: 'Pickup Scheduled' },
  { key: 'PICKED_UP_INSPECTING', label: 'Inspecting' },
  { key: 'LIVE', label: 'Live' },
  { key: 'REJECTED', label: 'Rejected' }
];

export default function AdminPipelinePage() {
  const { id: routeListingId } = useParams();
  const { authenticated: serverAuth, isAdmin: serverIsAdmin, setDrawer, showToast, refreshState } =
    useRentables();
  const { user: authUser, isAdmin: supaIsAdmin } = useAuth();

  const authenticated = Boolean(authUser);
  const isAdmin = Boolean(authUser && supaIsAdmin);

  const [profilesList, setProfilesList] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [listings, setListings] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(false);

  // Selected listing detail drawer
  const [selected, setSelected] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  // Transition form fields
  const [courierPartner, setCourierPartner] = useState('Shadowfax Logistics');
  const [trackingId, setTrackingId] = useState('');
  const [pickupAt, setPickupAt] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');

  const loadAdminListings = useCallback(
    async (tab = statusFilter) => {
      if (!authenticated || !isAdmin) return;
      setLoading(true);
      try {
        const [res, profilesRes] = await Promise.all([
          RentablesAPI.getAdminListings(tab),
          supabase
            .from('profiles')
            .select('id, full_name, email, avatar_url, role, created_at')
            .order('created_at', { ascending: false })
        ]);
        setListings(res.listings || []);
        setCounts(res.counts || {});
        if (!profilesRes.error && Array.isArray(profilesRes.data)) {
          setProfilesList(profilesRes.data);
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [authenticated, isAdmin, statusFilter, showToast]
  );

  useEffect(() => {
    loadAdminListings(statusFilter);
  }, [loadAdminListings, statusFilter]);

  const openDetail = useCallback(
    async (id) => {
      try {
        const res = await RentablesAPI.getAdminListingDetail(id);
        const item = res.listing;
        setSelected(item);
        setCourierPartner(item.courier_partner || 'Shadowfax Logistics');
        setTrackingId(item.courier_tracking_id || `RT-${Math.floor(100000 + Math.random() * 900000)}`);
        setPickupAt(
          item.pickup_scheduled_at ||
            `${item.preferred_pickup_date || ''} (${item.preferred_pickup_slot || 'Morning'})`
        );
        setInspectionNotes(item.inspection_notes || '');
        setRejectionReason('');
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (routeListingId && authenticated && isAdmin) {
      openDetail(routeListingId);
    }
  }, [routeListingId, authenticated, isAdmin, openDetail]);

  const handleAction = async (actionFn) => {
    if (!selected) return;
    setBusyAction(true);
    try {
      const res = await actionFn();
      if (res.listing) setSelected(res.listing);
      await loadAdminListings(statusFilter);
      await refreshState();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyAction(false);
    }
  };

  if (!authenticated || !isAdmin) {
    return (
      <main className="max-w-xl mx-auto px-4 py-16 w-full flex-1 flex items-center">
        <div className="bg-white rounded-3xl p-8 border border-[#14505C]/15 shadow-md text-center w-full flex flex-col items-center gap-4">
          <span className="material-symbols-outlined text-4xl text-[#D9674A]">
            admin_panel_settings
          </span>
          <h1 className="font-heading font-extrabold text-xl text-[#1E2A2F]">
            Admin Pipeline Restricted
          </h1>
          <p className="text-xs text-[#1E2A2F]/70">
            {authenticated
              ? `Signed in as ${authUser?.email || 'Guest'}, which is not authorized. Admin access is restricted to ${ADMIN_EMAILS.join(', ')}.`
              : `Sign in with an Admin Google/Email account (${ADMIN_EMAILS.join(', ')}) to review Stage 1 requests & manage users.`}
          </p>
          <button
            type="button"
            onClick={() => setDrawer('login')}
            className="px-6 py-3 rounded-full bg-[#14505C] text-[#FAF5EC] text-xs font-extrabold"
          >
            Sign In as Admin
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full flex-1 flex flex-col gap-6">
      <div className="bg-[#14505C] text-[#FAF5EC] rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div>
          <span className="px-3 py-1 rounded-full bg-[#D9674A] text-white text-[10px] font-extrabold uppercase tracking-wider">
            Stage 2 Admin Console
          </span>
          <h1 className="font-heading font-extrabold text-2xl mt-2">
            Listing Approval & Courier Dispatch Pipeline
          </h1>
        </div>
        <button
          type="button"
          onClick={() => loadAdminListings(statusFilter)}
          className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          Refresh Queue
        </button>
      </div>

      {/* Admin User Directory (`public.profiles`: Admin vs Standard Member) */}
      <section className="bg-white rounded-3xl border border-[#14505C]/15 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-heading font-extrabold text-sm text-[#1E2A2F]">
              Registered Accounts &amp; Roles ({profilesList.length})
            </h2>
            <p className="text-[11px] text-[#1E2A2F]/65">
              Admin Role: <strong>{ADMIN_EMAILS.join(', ')}</strong> • All other signed-in emails receive Standard Member access
            </p>
          </div>
        </div>
        {profilesList.length === 0 ? (
          <p className="text-xs text-[#1E2A2F]/60">
            No profiles synced yet — accounts appear here automatically upon Google or Email sign-up.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {profilesList.map((p) => (
              <div
                key={p.id}
                className="p-3 rounded-2xl bg-[#FAF5EC] border border-[#14505C]/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#1E2A2F] truncate">
                    {p.full_name || 'Rentables Member'}
                  </div>
                  <div className="text-[11px] text-[#1E2A2F]/65 truncate">{p.email}</div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase shrink-0 ${
                    p.role === 'admin'
                      ? 'bg-[#E2664B] text-white'
                      : 'bg-[#28B49E]/15 text-[#14505C]'
                  }`}
                >
                  {p.role === 'admin' ? 'Admin' : 'User'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Status Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setStatusFilter(t.key)}
            className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
              statusFilter === t.key
                ? 'bg-[#14505C] text-[#FAF5EC]'
                : 'bg-white text-[#1E2A2F] border border-[#14505C]/15 hover:bg-[#EFE7D6]'
            }`}
          >
            {t.label} ({counts[t.key] ?? 0})
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-[#14505C]/15 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs font-bold text-[#14505C]">
            Loading pipeline requests...
          </div>
        ) : listings.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#1E2A2F]/65">
            No listing requests in this status bucket.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF5EC] text-[#14505C] uppercase text-[10px] font-extrabold">
                <tr>
                  <th className="p-4">Product</th>
                  <th className="p-4">Owner</th>
                  <th className="p-4">Rate</th>
                  <th className="p-4">Pickup Window</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14505C]/10">
                {listings.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF5EC]/60">
                    <td className="p-4 font-bold text-[#1E2A2F] flex items-center gap-3">
                      <img
                        src={item.imageUrl || item.images?.[0] || '/assets/rentables-logo.png'}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                      <div>
                        <div>{item.title}</div>
                        <div className="text-[10px] text-[#1E2A2F]/55 uppercase">
                          {item.category}
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="font-bold">{item.owner_display_name}</div>
                      <div className="text-[10px] text-[#1E2A2F]/60">
                        {item.owner_city_area}
                      </div>
                    </td>
                    <td className="p-4 font-extrabold text-[#14505C]">₹{item.daily_rate}/day</td>
                    <td className="p-4">
                      <div>{item.preferred_pickup_date}</div>
                      <div className="text-[10px] text-[#1E2A2F]/60">
                        {item.preferred_pickup_slot}
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full bg-[#EFE7D6] text-[#14505C] font-extrabold text-[10px]">
                        {item.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(item.id)}
                        className="px-4 py-2 rounded-full bg-[#14505C] text-[#FAF5EC] font-bold text-[11px]"
                      >
                        Review →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin Detail & Transition Modal Drawer */}
      {selected && (
        <div className="fixed inset-0 z-[85] bg-black/50 flex justify-end">
          <aside className="w-full max-w-lg bg-[#FAF5EC] h-full overflow-y-auto p-6 flex flex-col gap-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#14505C]/15">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-[#D9674A]">
                  {selected.status}
                </span>
                <h2 className="font-heading font-extrabold text-lg text-[#1E2A2F]">
                  {selected.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-full hover:bg-black/10"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#14505C]/12 text-xs flex flex-col gap-2">
              <div className="font-extrabold text-[#14505C]">Private Owner & Pickup Logistics</div>
              <div>Owner: <strong>{selected.owner_display_name}</strong> ({selected.owner_email})</div>
              <div>Phone: <strong>{selected.owner_phone}</strong></div>
              <div>Address: <strong>{selected.pickup_full_address}</strong> — PIN {selected.pickup_pincode}</div>
              <div>Condition: {selected.condition_notes || 'N/A'}</div>
              <div>
                Admin Gmail Alert:{' '}
                <strong className={selected.admin_email_sent ? 'text-[#14505C]' : 'text-[#D9674A]'}>
                  {selected.admin_email_sent ? 'Sent' : 'Not Sent / Pending'}
                </strong>
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  handleAction(async () => {
                    const r = await RentablesAPI.resendAdminEmail(selected.id);
                    showToast(
                      r.admin_email_sent ? 'Admin Gmail resent!' : r.error || 'Email resend failed',
                      r.admin_email_sent ? 'success' : 'error'
                    );
                    return r;
                  })
                }
                className="mt-1 self-start px-3.5 py-1.5 rounded-full bg-[#EFE7D6] text-[#14505C] font-bold text-[11px]"
              >
                Resend Gmail Alert
              </button>
            </div>

            {/* Stage Transitions */}
            {selected.status === 'PENDING_APPROVAL' && (
              <div className="bg-white rounded-2xl p-4 border border-[#14505C]/15 flex flex-col gap-3 text-xs">
                <h3 className="font-bold text-[#14505C]">
                  Approve & Schedule Courier Pickup
                </h3>
                <input
                  type="text"
                  value={courierPartner}
                  onChange={(e) => setCourierPartner(e.target.value)}
                  placeholder="Courier Partner (e.g. Shadowfax)"
                  className="px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#14505C]/15"
                />
                <input
                  type="text"
                  value={trackingId}
                  onChange={(e) => setTrackingId(e.target.value)}
                  placeholder="Tracking ID"
                  className="px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#14505C]/15 font-mono"
                />
                <input
                  type="text"
                  value={pickupAt}
                  onChange={(e) => setPickupAt(e.target.value)}
                  placeholder="Scheduled Pickup Date/Time"
                  className="px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#14505C]/15"
                />
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handleAction(async () => {
                      const r = await RentablesAPI.approvePickup(selected.id, {
                        courier_partner: courierPartner,
                        courier_tracking_id: trackingId,
                        pickup_scheduled_at: pickupAt
                      });
                      showToast('Approved & courier scheduled!', 'success');
                      return r;
                    })
                  }
                  className="py-3 rounded-full bg-[#14505C] text-[#FAF5EC] font-extrabold"
                >
                  Approve & Dispatch Courier →
                </button>
              </div>
            )}

            {selected.status === 'APPROVED_PICKUP_SCHEDULED' && (
              <div className="bg-white rounded-2xl p-4 border border-[#14505C]/15 flex flex-col gap-3 text-xs">
                <h3 className="font-bold text-[#14505C]">Mark Picked Up & Begin Inspection</h3>
                <textarea
                  rows={2}
                  value={inspectionNotes}
                  onChange={(e) => setInspectionNotes(e.target.value)}
                  placeholder="Initial courier pickup / quality check notes..."
                  className="px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#14505C]/15"
                />
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handleAction(async () => {
                      const r = await RentablesAPI.markPickedUp(selected.id, {
                        inspection_notes: inspectionNotes
                      });
                      showToast('Marked as PICKED_UP_INSPECTING!', 'success');
                      return r;
                    })
                  }
                  className="py-3 rounded-full bg-[#F2B134] text-[#1E2A2F] font-extrabold"
                >
                  Mark Picked Up →
                </button>
              </div>
            )}

            {selected.status === 'PICKED_UP_INSPECTING' && (
              <div className="bg-white rounded-2xl p-4 border border-[#8CD843] flex flex-col gap-3 text-xs">
                <h3 className="font-bold text-[#14505C]">Publish Live on Public Storefront</h3>
                <textarea
                  rows={2}
                  value={inspectionNotes}
                  onChange={(e) => setInspectionNotes(e.target.value)}
                  placeholder="Final passed inspection summary..."
                  className="px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#14505C]/15"
                />
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handleAction(async () => {
                      const r = await RentablesAPI.publishListing(selected.id, {
                        inspection_notes: inspectionNotes
                      });
                      showToast('Published LIVE on marketplace!', 'success');
                      return r;
                    })
                  }
                  className="py-3 rounded-full bg-[#8CD843] text-[#1E2A2F] font-extrabold"
                >
                  Pass Inspection & Publish LIVE ✓
                </button>
              </div>
            )}

            {selected.status !== 'LIVE' && selected.status !== 'REJECTED' && (
              <div className="bg-white rounded-2xl p-4 border border-[#D9674A]/30 flex flex-col gap-3 text-xs">
                <h3 className="font-bold text-[#D9674A]">Reject Request</h3>
                <input
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Mandatory rejection reason for owner..."
                  className="px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#D9674A]/30"
                />
                <button
                  type="button"
                  disabled={busyAction || !rejectionReason.trim()}
                  onClick={() =>
                    handleAction(async () => {
                      const r = await RentablesAPI.rejectListing(
                        selected.id,
                        rejectionReason.trim()
                      );
                      showToast('Request rejected and owner notified.', 'info');
                      return r;
                    })
                  }
                  className="py-2.5 rounded-full bg-[#D9674A] disabled:opacity-40 text-white font-bold"
                >
                  Reject Listing
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
