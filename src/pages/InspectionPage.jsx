import React, { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { RentablesAPI } from '../api/client';
import { useRentables } from '../context/RentablesContext';

export default function InspectionPage() {
  const { rentals, refreshState, showToast } = useRentables();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeRentals = rentals.filter((r) => !r.isSettled);
  const requestedId = searchParams.get('rentalId');

  const [selectedId, setSelectedId] = useState(requestedId || '');
  const [opticsDefect, setOpticsDefect] = useState(false);
  const [bodyDefect, setBodyDefect] = useState(false);
  const [accDefect, setAccDefect] = useState(false);
  const [returnNotes, setReturnNotes] = useState('');
  const [signRenter, setSignRenter] = useState(true);
  const [signLender, setSignLender] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeRentals.length > 0 && !activeRentals.some((r) => r.rentalId === selectedId)) {
      setSelectedId(
        requestedId && activeRentals.some((r) => r.rentalId === requestedId)
          ? requestedId
          : activeRentals[0].rentalId
      );
    }
  }, [activeRentals, requestedId, selectedId]);

  const activeRental = activeRentals.find((r) => r.rentalId === selectedId) || activeRentals[0];

  const totalFine = (opticsDefect ? 350 : 0) + (bodyDefect ? 500 : 0) + (accDefect ? 800 : 0);
  const baseBalance = activeRental?.balanceDue || 0;

  const handleSubmit = async () => {
    if (!activeRental) return;
    if (!signRenter || !signLender) {
      return showToast('Both Renter and Lender digital signatures are required.', 'error');
    }
    setSubmitting(true);
    try {
      await RentablesAPI.submitInspection(activeRental.rentalId, {
        opticsClean: !opticsDefect,
        bodyClean: !bodyDefect,
        accessoriesComplete: !accDefect,
        notes: returnNotes.trim(),
        damageFine: totalFine
      });
      await refreshState();
      showToast('Inspection saved! Directing to final settlement.', 'success');
      navigate('/renter');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (activeRentals.length === 0) {
    return (
      <main className="max-w-xl mx-auto px-4 py-16 text-center flex-1 flex items-center">
        <div className="bg-white rounded-3xl p-12 border border-[#14505C]/15 shadow-sm w-full flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-[#14505C]/40">fact_check</span>
          <h1 className="font-heading font-extrabold text-xl text-[#1E2A2F]">
            No Active Rentals to Inspect
          </h1>
          <p className="text-xs text-[#1E2A2F]/65 leading-relaxed">
            Once you book equipment on Rentables, its pre-delivery condition log and interactive post-return inspection will appear here.
          </p>
          <Link
            to="/browse"
            className="mt-3 px-6 py-3 rounded-full bg-[#14505C] text-[#FAF5EC] font-extrabold text-xs"
          >
            Browse Equipment →
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full flex-1 flex flex-col gap-6">
      {/* Header Bar */}
      <section className="bg-[#14505C] text-[#FAF5EC] rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="px-3 py-0.5 rounded-full bg-[#F2B134] text-[#1E2A2F] text-xs font-extrabold">
              Order #{activeRental.rentalId}
            </span>
            <span className="text-xs text-[#FAF5EC]/80">
              Lender: {activeRental.lenderName}
            </span>
          </div>
          <h1 className="font-heading font-extrabold text-2xl">
            Inspection: {activeRental.itemTitle}
          </h1>
        </div>

        {activeRentals.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <label className="font-semibold text-[#FAF5EC]/80">Select Rental:</label>
            <select
              value={activeRental.rentalId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="bg-white/15 border border-white/25 text-white font-bold px-3.5 py-2 rounded-full focus:outline-none"
            >
              {activeRentals.map((r) => (
                <option key={r.rentalId} value={r.rentalId} className="text-[#1E2A2F]">
                  {r.rentalId} — {r.itemTitle}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Two-Stage Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Stage 1 Baseline */}
        <section className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 border border-[#14505C]/15 shadow-xs flex flex-col gap-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#14505C]/10">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#14505C]">
                STAGE 01
              </span>
              <h2 className="font-heading font-bold text-lg text-[#1E2A2F]">
                Pre-Delivery Baseline
              </h2>
              <p className="text-xs text-[#1E2A2F]/60">
                Handover Date: {activeRental.startDate}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#8CD843]/25 text-[#14505C] text-xs font-extrabold flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">lock</span>
              Logged
            </span>
          </div>

          <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#FAF5EC]">
            <img
              src={activeRental.imageUrl}
              alt={activeRental.itemTitle}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#14505C]/10 text-xs">
            <div className="font-bold text-[#14505C] mb-1">Recorded Baseline Condition Notes</div>
            <p className="text-[#1E2A2F]/80">{activeRental.preDeliveryNotes}</p>
          </div>
        </section>

        {/* Stage 2 Comparison */}
        <section className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 border border-[#14505C]/15 shadow-md flex flex-col gap-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#14505C]/10">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9674A]">
                STAGE 02
              </span>
              <h2 className="font-heading font-bold text-lg text-[#1E2A2F]">
                Post-Return Comparison
              </h2>
              <p className="text-xs text-[#1E2A2F]/65">
                Compare condition on return against baseline
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#F2B134]/25 text-[#1E2A2F] text-xs font-extrabold">
              Interactive
            </span>
          </div>

          {/* 3 Inspection Switches */}
          <div className="flex flex-col gap-3.5 text-xs">
            {[
              {
                label: '1. Primary Function & Optics',
                isDefect: opticsDefect,
                setDefect: setOpticsDefect,
                cleanText: '✓ Clean (₹0)',
                defectText: 'New Issue (+₹350)'
              },
              {
                label: '2. Outer Body Housing',
                isDefect: bodyDefect,
                setDefect: setBodyDefect,
                cleanText: '✓ Clean (₹0)',
                defectText: 'New Dent (+₹500)'
              },
              {
                label: '3. Accessories & Cables',
                isDefect: accDefect,
                setDefect: setAccDefect,
                cleanText: '✓ Complete (₹0)',
                defectText: 'Missing Item (+₹800)'
              }
            ].map((row, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#14505C]/10 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#1E2A2F]">{row.label}</span>
                  <span
                    className={`text-[11px] font-extrabold ${
                      row.isDefect ? 'text-[#D9674A]' : 'text-[#14505C]'
                    }`}
                  >
                    {row.isDefect ? row.defectText : 'Matches Baseline'}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => row.setDefect(false)}
                    className={`flex-1 py-2.5 px-3 rounded-full font-extrabold text-xs transition-colors ${
                      !row.isDefect
                        ? 'bg-[#8CD843] text-[#1E2A2F]'
                        : 'bg-white text-[#1E2A2F]/60 border border-[#14505C]/15'
                    }`}
                  >
                    {row.cleanText}
                  </button>
                  <button
                    type="button"
                    onClick={() => row.setDefect(true)}
                    className={`flex-1 py-2.5 px-3 rounded-full font-extrabold text-xs transition-colors ${
                      row.isDefect
                        ? 'bg-[#D9674A] text-white'
                        : 'bg-white text-[#1E2A2F]/60 border border-[#14505C]/15'
                    }`}
                  >
                    {row.defectText}
                  </button>
                </div>
              </div>
            ))}

            <div>
              <label className="block font-bold uppercase text-[10px] text-[#14505C] mb-1">
                Return Notes
              </label>
              <input
                type="text"
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                placeholder="Optional return condition notes..."
                className="w-full px-4 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#14505C]/15 text-xs"
              />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#F2B134] flex flex-col gap-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#1E2A2F]/70">Remaining 50% Balance</span>
              <span className="font-bold text-[#1E2A2F]">₹{baseBalance}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#1E2A2F]/70">New Defect Fines</span>
              <span
                className={`font-extrabold ${
                  totalFine > 0 ? 'text-[#D9674A]' : 'text-[#14505C]'
                }`}
              >
                {totalFine > 0 ? `+ ₹${totalFine} (Defect Fine)` : '₹0 (Zero Damage)'}
              </span>
            </div>
            <div className="pt-2 border-t border-[#14505C]/15 flex justify-between items-baseline">
              <span className="font-extrabold text-sm text-[#1E2A2F]">Total Due on Return</span>
              <span className="text-2xl font-extrabold text-[#14505C]">
                ₹{baseBalance + totalFine}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs bg-[#FAF5EC] p-4 rounded-2xl border border-[#14505C]/10">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={signRenter}
                onChange={(e) => setSignRenter(e.target.checked)}
                className="w-4 h-4 accent-[#14505C]"
              />
              <span>
                Renter Sign-off: <strong>{activeRental.renterName}</strong>
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={signLender}
                onChange={(e) => setSignLender(e.target.checked)}
                className="w-4 h-4 accent-[#14505C]"
              />
              <span>
                Lender Sign-off: <strong>{activeRental.lenderName}</strong>
              </span>
            </label>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="w-full py-3.5 rounded-full bg-[#14505C] hover:bg-[#0f3f49] text-[#FAF5EC] font-extrabold text-sm shadow-md flex items-center justify-center gap-2"
          >
            <span>
              {submitting ? 'Saving Inspection...' : 'Save Inspection & Proceed to Settlement'}
            </span>
            <span className="material-symbols-outlined text-[18px]">verified</span>
          </button>
        </section>
      </div>
    </main>
  );
}
