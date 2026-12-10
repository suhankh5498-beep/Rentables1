import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useDeliveryLocation } from '../context/LocationContext';
import { useRentables } from '../context/RentablesContext';
import { uploadGearPhoto, createGearListing } from '../services/gearService';
import { calculateOrderCommission } from '../lib/commission';

const CATEGORIES = ['Electronics', 'Audio', 'Cameras', 'Camping', 'Tools', 'Gaming'];
const CONDITIONS = ['Like New', 'Good', 'Well Used'];

export default function ListProductPage() {
  const { user, profile } = useAuth();
  const { activeAddress, openPicker } = useDeliveryLocation();
  const { showToast } = useRentables();

  // Block 1 — Gear Basics (1-4 photos, Title, Category)
  const [photos, setPhotos] = useState([]); // Array<{ id, file, previewUrl }>
  const [dragActive, setDragActive] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Cameras');

  // Block 2 — Pricing & Condition
  const [pricePerDay, setPricePerDay] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('');
  const [condition, setCondition] = useState('Like New');
  const [description, setDescription] = useState('');

  // Block 3 — Pickup Location & Submit
  const [pickupLocation, setPickupLocation] = useState('');
  const [locationEdited, setLocationEdited] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedListing, setSubmittedListing] = useState(null);

  // Auto-populate pickup location from LocationProvider unless user manually edited it
  useEffect(() => {
    if (!locationEdited && activeAddress) {
      const formatted = [activeAddress.area || activeAddress.city, activeAddress.pincode]
        .filter(Boolean)
        .join(', ');
      setPickupLocation(formatted || activeAddress.formatted_address || '');
    }
  }, [activeAddress, locationEdited]);

  const appendFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter((f) => f.type?.startsWith('image/'));
    if (incoming.length === 0) {
      setErrorMsg('Please choose valid image files (PNG, JPG, or WebP).');
      return;
    }

    const slotsLeft = 4 - photos.length;
    if (slotsLeft <= 0) {
      setErrorMsg('Maximum 4 photos allowed per listing.');
      return;
    }

    setErrorMsg('');
    incoming.slice(0, slotsLeft).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) =>
            prev.length < 4
              ? [
                  ...prev,
                  {
                    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    file,
                    previewUrl: reader.result
                  }
                ]
              : prev
          );
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    appendFiles(e.dataTransfer?.files);
  };

  const handleRemovePhoto = (id) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const resetForm = () => {
    setPhotos([]);
    setTitle('');
    setCategory('Cameras');
    setPricePerDay('');
    setSecurityDeposit('');
    setCondition('Like New');
    setDescription('');
    setLocationEdited(false);
    setErrorMsg('');
    setSubmittedListing(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user?.id) {
      setErrorMsg('Please sign in to submit your listing request.');
      return;
    }
    if (photos.length === 0) {
      setErrorMsg('Please upload at least 1 photo (up to 4 photos).');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Please enter a product title.');
      return;
    }
    const numericPrice = Number(pricePerDay);
    if (!numericPrice || numericPrice <= 0) {
      setErrorMsg('Please enter a valid Daily Rent (₹ / day).');
      return;
    }
    if (!pickupLocation.trim()) {
      setErrorMsg('Please provide a pickup location.');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedUrls = [];
      for (const item of photos) {
        const url = await uploadGearPhoto(item.file, user.id);
        if (url) uploadedUrls.push(url);
      }

      const ownerName =
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Rentables Member';

      const created = await createGearListing({
        user_id: user.id,
        owner_id: user.id,
        owner_name: ownerName,
        owner_email: user.email || '',
        title: title.trim(),
        category,
        price_per_day: numericPrice,
        security_deposit: Number(securityDeposit || 0),
        condition,
        description: description.trim(),
        pickup_location: pickupLocation.trim(),
        pickup_latitude: activeAddress?.latitude ?? null,
        pickup_longitude: activeAddress?.longitude ?? null,
        images: uploadedUrls,
        image_url: uploadedUrls[0] || '',
        listing_status: 'pending_approval'
      });

      showToast('Listing request submitted! Pending Admin Approval.', 'success');
      setSubmittedListing(created);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to submit listing request right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const upfrontPreview = Math.round((Number(pricePerDay) || 0) * 0.5);

  if (submittedListing) {
    const thumb =
      (Array.isArray(submittedListing.images) && submittedListing.images[0]) ||
      submittedListing.image_url ||
      '/assets/images/asset_01.jpg';

    return (
      <main className="min-h-[calc(100vh-140px)] bg-[#F8FAFC] px-3 sm:px-6 py-8 sm:py-12">
        <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-lg p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-[#28B49E]/15 border border-[#28B49E]/30 text-[#28B49E] flex items-center justify-center">
            <span className="material-symbols-outlined text-4xl">check_circle</span>
          </div>

          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4A255]/20 text-[#9A5B00] text-[11px] font-extrabold uppercase tracking-wider mb-2">
              <span className="w-2 h-2 rounded-full bg-[#F4A255]" />
              Pending Admin Approval
            </span>
            <h1 className="font-heading font-extrabold text-2xl text-[#134252]">
              Listing Request Submitted
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Your listing request has been sent to the Rentables Admin for review. It will go live on the platform as soon as it is approved.
            </p>
          </div>

          {/* Summary Card */}
          <div className="w-full rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 flex items-center gap-4 text-left">
            <img
              src={thumb}
              alt={submittedListing.title}
              className="w-20 h-20 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
            />
            <div className="min-w-0 flex-1 text-xs">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#28B49E]">
                {submittedListing.category} • {submittedListing.condition}
              </span>
              <h2 className="font-heading font-extrabold text-sm text-[#134252] truncate mt-0.5">
                {submittedListing.title}
              </h2>
              <p className="text-slate-600 mt-0.5 truncate">
                Pickup: {submittedListing.pickup_location}
              </p>
              <p className="font-heading font-extrabold text-sm text-[#134252] mt-1">
                ₹{Number(submittedListing.price_per_day).toLocaleString('en-IN')}/day
                {Number(submittedListing.security_deposit) > 0 && (
                  <span className="text-[11px] font-semibold text-slate-500 ml-2">
                    • Deposit ₹{Number(submittedListing.security_deposit).toLocaleString('en-IN')}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full pt-1">
            <Link
              to="/owner#my-listings"
              className="py-3 px-4 rounded-xl bg-[#134252] hover:bg-[#195367] text-white font-extrabold text-xs sm:text-sm text-center transition-colors"
            >
              View My Listings
            </Link>
            <button
              type="button"
              onClick={resetForm}
              className="py-3 px-4 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 text-[#134252] font-extrabold text-xs sm:text-sm transition-colors"
            >
              List Another Product
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-140px)] bg-[#F8FAFC] px-3 sm:px-6 py-6 sm:py-10">
      <div className="max-w-2xl mx-auto flex flex-col gap-5">
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#28B49E]/15 text-[#134252] text-[10px] font-extrabold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-[#28B49E]" />
              60-Second Listing
            </span>
            <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#134252] mt-1.5">
              List a Product
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Fill 3 quick blocks to put your idle gear up for rent.
            </p>
          </div>
          <Link
            to="/"
            className="text-xs font-bold text-[#134252]/70 hover:text-[#134252] shrink-0"
          >
            ← Back
          </Link>
        </div>

        {/* Single Clean White Card with 3 Compact Visual Blocks */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-slate-200 shadow-lg shadow-slate-200/40 p-5 sm:p-7 flex flex-col gap-6 text-xs"
        >
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-[#E2664B]/10 border border-[#E2664B]/35 text-[#B42318] font-semibold flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[17px] shrink-0 mt-0.5">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {/* BLOCK 1 — Gear Basics */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-[#134252] text-white font-heading font-extrabold text-xs flex items-center justify-center">
                1
              </span>
              <div>
                <h2 className="font-heading font-extrabold text-sm sm:text-base text-[#134252]">
                  Gear Basics
                </h2>
                <p className="text-[11px] text-slate-500">Photos (1–4), title &amp; category</p>
              </div>
            </div>

            {/* 1–4 Photo Dropzone + Previews */}
            <div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`rounded-2xl border-2 border-dashed p-4 transition-colors ${
                  dragActive
                    ? 'border-[#28B49E] bg-[#28B49E]/10'
                    : 'border-slate-300 bg-[#F8FAFC]'
                }`}
              >
                {photos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3">
                    {photos.map((p, idx) => (
                      <div
                        key={p.id}
                        className="relative aspect-square rounded-xl overflow-hidden bg-white border border-slate-200"
                      >
                        <img
                          src={p.previewUrl}
                          alt={`Gear ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#134252]/90 text-white text-[9px] font-bold">
                            Cover
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(p.id)}
                          aria-label="Remove photo"
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#E2664B] text-white flex items-center justify-center shadow-xs"
                        >
                          <span className="material-symbols-outlined text-[14px]">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {photos.length < 4 && (
                  <label className="flex flex-col sm:flex-row items-center justify-center gap-2.5 py-3 cursor-pointer text-center sm:text-left">
                    <span className="w-10 h-10 rounded-xl bg-[#28B49E]/15 text-[#28B49E] flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[22px]">add_a_photo</span>
                    </span>
                    <div>
                      <span className="font-extrabold text-[#134252] block">
                        {photos.length === 0
                          ? 'Drag & drop or tap to upload 1–4 photos'
                          : `Add up to ${4 - photos.length} more photo(s)`}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        PNG, JPG, or WebP • Uploaded directly to Supabase Storage
                      </span>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        appendFiles(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#134252] mb-1">Product Title *</label>
              <input
                type="text"
                required
                disabled={submitting}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Sony A7 IV Mirrorless Camera"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#134252] mb-1.5">Category *</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    disabled={submitting}
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                      category === cat
                        ? 'bg-[#134252] text-white border-[#134252] shadow-xs'
                        : 'bg-[#F8FAFC] text-[#134252] border-slate-200 hover:border-[#28B49E]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* BLOCK 2 — Pricing & Condition */}
          <section className="flex flex-col gap-4 pt-5 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-[#28B49E] text-white font-heading font-extrabold text-xs flex items-center justify-center">
                2
              </span>
              <div>
                <h2 className="font-heading font-extrabold text-sm sm:text-base text-[#134252]">
                  Pricing &amp; Condition
                </h2>
                <p className="text-[11px] text-slate-500">Set your daily rate &amp; item state</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#134252] mb-1">Daily Rent (₹ / day) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  disabled={submitting}
                  value={pricePerDay}
                  onChange={(e) => setPricePerDay(e.target.value)}
                  placeholder="499"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm font-bold text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
                />
                {Number(pricePerDay) > 0 && (
                  <div className="mt-1.5 flex flex-col gap-1">
                    <span className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#28B49E]/10 border border-[#28B49E]/25 text-[11px] font-semibold text-[#134252]">
                      <span>
                        Rentables fee: 2.5% (₹
                        {calculateOrderCommission(Number(pricePerDay)).commissionAmount.toLocaleString('en-IN')}
                        /day)
                      </span>
                      <span>•</span>
                      <strong className="text-[#0F766E]">
                        You earn: ₹
                        {calculateOrderCommission(Number(pricePerDay)).ownerPayoutAmount.toLocaleString('en-IN')}
                        /day
                      </strong>
                    </span>
                    {upfrontPreview > 0 && (
                      <span className="text-[11px] font-bold text-[#28B49E] block">
                        50% upfront escrow: ₹{upfrontPreview.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-[#134252] mb-1">
                  Refundable Deposit (₹, Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={submitting}
                  value={securityDeposit}
                  onChange={(e) => setSecurityDeposit(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm font-bold text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#134252] mb-1.5">Condition *</label>
              <div className="grid grid-cols-3 gap-2">
                {CONDITIONS.map((cond) => (
                  <button
                    key={cond}
                    type="button"
                    disabled={submitting}
                    onClick={() => setCondition(cond)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition-all ${
                      condition === cond
                        ? 'bg-[#28B49E]/15 text-[#134252] border-[#28B49E]'
                        : 'bg-[#F8FAFC] text-slate-600 border-slate-200 hover:border-[#28B49E]/50'
                    }`}
                  >
                    {cond}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#134252] mb-1">Short Description</label>
              <textarea
                rows={3}
                disabled={submitting}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mention included accessories, battery count, carrying case, or usage notes..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
              />
            </div>
          </section>

          {/* BLOCK 3 — Pickup Location & Submit */}
          <section className="flex flex-col gap-4 pt-5 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-xl bg-[#F4A255] text-[#134252] font-heading font-extrabold text-xs flex items-center justify-center">
                3
              </span>
              <div>
                <h2 className="font-heading font-extrabold text-sm sm:text-base text-[#134252]">
                  Pickup Location &amp; Submit
                </h2>
                <p className="text-[11px] text-slate-500">
                  Auto-filled from your active Rentables location
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#134252]">Pickup Location *</label>
                <button
                  type="button"
                  onClick={() => {
                    setLocationEdited(false);
                    openPicker();
                  }}
                  className="text-[11px] font-extrabold text-[#28B49E] hover:underline flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">pin_drop</span>
                  <span>Change on Map</span>
                </button>
              </div>
              <input
                type="text"
                required
                disabled={submitting}
                value={pickupLocation}
                onChange={(e) => {
                  setLocationEdited(true);
                  setPickupLocation(e.target.value);
                }}
                placeholder="e.g., Indiranagar, Bengaluru 560038"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 w-full py-3.5 px-6 rounded-2xl bg-[#134252] hover:bg-[#195367] disabled:opacity-55 text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  <span>Submitting Listing Request...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[20px] text-[#F4A255]">
                    check_circle
                  </span>
                  <span>Submit Listing Request</span>
                </>
              )}
            </button>
          </section>
        </form>
      </div>
    </main>
  );
}
