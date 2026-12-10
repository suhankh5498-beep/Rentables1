import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDeliveryLocation } from '../context/LocationContext';
import { useRentables } from '../context/RentablesContext';
import { uploadGearPhoto, createGearListing } from '../services/gearService';

const GEAR_CATEGORIES = ['Electronics', 'Audio', 'Cameras', 'Camping', 'Tools', 'Gaming'];
const CONDITIONS = ['Like New', 'Good', 'Well Used'];

export const LIST_GEAR_INTENT_KEY = 'rentables_open_list_gear';

export default function ListGearModal({ open, onClose, onPublished }) {
  const { user, profile } = useAuth();
  const { activeAddress, openPicker } = useDeliveryLocation();
  const { showToast } = useRentables();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Cameras');
  const [pricePerDay, setPricePerDay] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('');
  const [condition, setCondition] = useState('Like New');
  const [description, setDescription] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');

  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Auto-populate pickup location from active delivery location when opened
  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (activeAddress) {
      const addrLabel = [activeAddress.area || activeAddress.city, activeAddress.pincode]
        .filter(Boolean)
        .join(', ');
      setPickupLocation((prev) => prev || addrLabel || activeAddress.formatted_address || '');
    }
  }, [open, activeAddress]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select an image file (PNG, JPG, or WebP).');
      return;
    }
    setErrorMsg('');
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoPreview(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const resetForm = () => {
    setTitle('');
    setCategory('Cameras');
    setPricePerDay('');
    setSecurityDeposit('');
    setCondition('Like New');
    setDescription('');
    setPhotoFile(null);
    setPhotoPreview('');
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user?.id) {
      setErrorMsg('Please sign in first to publish your gear.');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Please enter a gear title.');
      return;
    }
    const numericPrice = Number(pricePerDay);
    if (!numericPrice || numericPrice <= 0) {
      setErrorMsg('Please enter a valid daily rental price in ₹.');
      return;
    }
    if (!pickupLocation.trim()) {
      setErrorMsg('Please provide a pickup location or neighborhood.');
      return;
    }

    setSubmitting(true);
    try {
      let uploadedImageUrl = '';
      if (photoFile) {
        uploadedImageUrl = await uploadGearPhoto(photoFile, user.id);
      }

      const ownerName =
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Rentables Member';

      const created = await createGearListing({
        user_id: user.id,
        owner_name: ownerName,
        title: title.trim(),
        category,
        price_per_day: numericPrice,
        security_deposit: Number(securityDeposit || 0),
        condition,
        description: description.trim(),
        pickup_location: pickupLocation.trim(),
        pickup_latitude: activeAddress?.latitude ?? null,
        pickup_longitude: activeAddress?.longitude ?? null,
        image_url: uploadedImageUrl
      });

      showToast('Your gear is live on Rentables!', 'success');
      resetForm();
      onPublished?.(created);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to publish gear right now.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const upfrontSplit = Math.round((Number(pricePerDay) || 0) * 0.5);

  return (
    <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div onClick={onClose} className="fixed inset-0 bg-[#134252]/65 backdrop-blur-xs" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="List Your Gear for Rent"
        className="relative z-10 w-full sm:max-w-xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#134252] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#28B49E]/20 border border-[#28B49E]/40 text-[#F4A255] flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">add_a_photo</span>
            </div>
            <div>
              <h2 className="font-heading font-extrabold text-base leading-tight">
                List Your Gear for Rent
              </h2>
              <p className="text-[11px] text-white/75">
                Publish real equipment to earn on Rentables
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full hover:bg-white/15 text-white/80 hover:text-white"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/35 text-[#B42318] font-semibold">
              {errorMsg}
            </div>
          )}

          {/* Photo Upload with Live Preview */}
          <div>
            <label className="block font-bold text-[#134252] mb-1.5">Gear Photo</label>
            {photoPreview ? (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#F8FAFC] h-44">
                <img
                  src={photoPreview}
                  alt="Gear preview"
                  className="w-full h-full object-contain p-2"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoFile(null);
                    setPhotoPreview('');
                  }}
                  className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#E2664B] text-white text-[10px] font-extrabold shadow-xs"
                >
                  Remove Photo
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#28B49E]/45 bg-[#F8FAFC] hover:bg-[#28B49E]/5 py-7 px-4 cursor-pointer transition-colors">
                <span className="w-11 h-11 rounded-2xl bg-[#28B49E]/15 text-[#28B49E] flex items-center justify-center">
                  <span className="material-symbols-outlined text-2xl">cloud_upload</span>
                </span>
                <div className="text-center">
                  <span className="font-extrabold text-[#134252] block">
                    Click to upload a photo of your gear
                  </span>
                  <span className="text-[11px] text-slate-500">PNG, JPG, or WebP up to 5 MB</span>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Gear Title */}
          <div>
            <label className="block font-bold text-[#134252] mb-1">Gear Title *</label>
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

          {/* Category & Condition */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#134252] mb-1">Category *</label>
              <select
                value={category}
                disabled={submitting}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm font-semibold text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
              >
                {GEAR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#134252] mb-1">Condition *</label>
              <select
                value={condition}
                disabled={submitting}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm font-semibold text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Price per Day & Security Deposit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#134252] mb-1">
                Rental Price per Day (₹) *
              </label>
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
              {upfrontSplit > 0 && (
                <span className="text-[10px] font-bold text-[#28B49E] mt-1 block">
                  50/50 Escrow: Renter pays ₹{upfrontSplit} upfront
                </span>
              )}
            </div>

            <div>
              <label className="block font-bold text-[#134252] mb-1">
                Security Deposit (₹, Optional)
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

          {/* Description */}
          <div>
            <label className="block font-bold text-[#134252] mb-1">Short Description</label>
            <textarea
              rows={2}
              disabled={submitting}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Included accessories, batteries, cables, or notes for renters..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
            />
          </div>

          {/* Pickup Location */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-[#134252]">Pickup Location *</label>
              <button
                type="button"
                onClick={() => openPicker()}
                className="text-[11px] font-extrabold text-[#28B49E] hover:underline"
              >
                Pick on Map
              </button>
            </div>
            <input
              type="text"
              required
              disabled={submitting}
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              placeholder="e.g., Indiranagar, Bengaluru 560038"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 w-full py-3.5 rounded-xl bg-[#134252] hover:bg-[#195367] disabled:opacity-55 text-white font-extrabold text-sm shadow-sm transition-all flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Publishing Gear...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[19px] text-[#28B49E]">
                  publish
                </span>
                <span>Publish Gear for Rent</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
