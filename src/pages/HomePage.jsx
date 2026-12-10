import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';
import {
  fetchApprovedGearListings,
  deleteGearListing,
  subscribeToGearListings
} from '../services/gearService';
import { StaggerReveal, StaggerItem } from '../components/StaggerReveal';
import GearListingCard from '../components/GearListingCard';

const CATEGORY_RAILS = [
  { id: 'all', label: 'All Deals', icon: 'apps' },
  { id: 'electronics', label: 'Electronics', icon: 'devices' },
  { id: 'audio', label: 'Audio', icon: 'headphones' },
  { id: 'cameras', label: 'Cameras', icon: 'photo_camera' },
  { id: 'camping', label: 'Camping', icon: 'camping' },
  { id: 'tools', label: 'Tools', icon: 'construction' },
  { id: 'gaming', label: 'Gaming', icon: 'sports_esports' }
];

const HERO_SLIDES = [
  {
    id: 0,
    tag: 'PEER GEAR MARKETPLACE',
    tagClass: 'bg-[#F2B134] text-[#134454]',
    title: 'Access Over Ownership — Verified Local Gear',
    subtitle:
      'Rent real neighbor-owned cameras, audio gear, tools, and gaming kits with 50/50 escrow protection.',
    ctaLabel: 'Explore Catalog →',
    ctaTo: '/browse',
    secondaryLabel: 'Open Merchant Portal',
    secondaryTo: '/merchant',
    bgClass: 'bg-gradient-to-r from-[#134454] via-[#175567] to-[#1D6A80] text-[#FAF5EC]',
    statTitle: 'Protection',
    statValue: '50/50',
    statColor: 'text-[#8CD843]'
  },
  {
    id: 1,
    tag: 'EARN FROM IDLE GEAR',
    tagClass: 'bg-[#8CD843] text-[#134454]',
    title: 'Turn Your Unused Equipment Into Passive Income',
    subtitle:
      'Upload photos, set your daily rental rate, and start earning safely with KYC-verified renters.',
    ctaLabel: 'Browse Categories →',
    ctaTo: '/browse',
    secondaryLabel: 'Manage Rentals',
    secondaryTo: '/renter',
    bgClass: 'bg-gradient-to-r from-[#1E2A2F] via-[#134454] to-[#1A4E5E] text-[#FAF5EC]',
    statTitle: 'Safety Shield',
    statValue: 'ACTIVE',
    statColor: 'text-[#F2B134]'
  }
];

export default function HomePage() {
  const { user: authUser } = useAuth();
  const { triggerLoginIntro, showToast } = useRentables();
  const navigate = useNavigate();

  const [slide, setSlide] = useState(0);
  const [gearListings, setGearListings] = useState([]);
  const [loadingGear, setLoadingGear] = useState(true);
  const [gearError, setGearError] = useState('');

  const loadGear = useCallback(async () => {
    setGearError('');
    try {
      const rows = await fetchApprovedGearListings();
      setGearListings(rows);
    } catch (err) {
      setGearError(err?.message || 'Unable to load community gear listings.');
    } finally {
      setLoadingGear(false);
    }
  }, []);

  useEffect(() => {
    void loadGear();
    const unsubscribe = subscribeToGearListings(() => {
      void loadGear();
    });
    return () => {
      unsubscribe();
    };
  }, [loadGear]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const handleOpenListGear = () => {
    if (!authUser) {
      navigate(`/login?redirect=${encodeURIComponent('/list-product')}`);
      return;
    }
    navigate('/list-product');
  };

  const handleDeleteGear = async (gear) => {
    if (!authUser?.id || gear.user_id !== authUser.id) return;
    try {
      await deleteGearListing(gear.id, authUser.id);
      setGearListings((prev) => prev.filter((item) => item.id !== gear.id));
      showToast(`Removed "${gear.title}"`, 'info');
    } catch (err) {
      showToast(err?.message || 'Unable to remove listing.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 w-full flex-1 flex flex-col gap-6 pt-5 sm:pt-6 pb-12">
      {/* 1. Category Quick-Pills Strip */}
      <section
        aria-label="Categories"
        className="bg-white rounded-2xl border border-[#134454]/12 p-3 sm:p-4 shadow-xs"
      >
        <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          {CATEGORY_RAILS.map((cat) => (
            <Link
              key={cat.id}
              to={cat.id === 'all' ? '/browse' : `/browse?category=${cat.id}`}
              className="flex flex-col items-center gap-1.5 min-w-[68px] sm:min-w-[82px] group shrink-0"
            >
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#FAF5EC] border border-[#134454]/15 group-hover:border-[#F2B134] group-hover:bg-[#134454] text-[#134454] group-hover:text-[#F2B134] flex items-center justify-center transition-all shadow-xs">
                <span className="material-symbols-outlined text-[22px] sm:text-[24px]">
                  {cat.icon}
                </span>
              </div>
              <span className="text-[11px] font-bold text-[#1E2A2F] group-hover:text-[#134454] whitespace-nowrap">
                {cat.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 2. Hero Banner */}
      <StaggerItem slot="hero">
        <section className="relative rounded-3xl overflow-hidden shadow-md border border-[#134454]/15">
          <div className="overflow-hidden">
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${slide * 100}%)` }}
            >
              {HERO_SLIDES.map((s) => (
                <div
                  key={s.id}
                  className={`min-w-full ${s.bgClass} p-6 sm:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6`}
                >
                  <div className="max-w-xl">
                    <div className="flex items-center gap-2 flex-wrap mb-3">
                      <span
                        className={`inline-block px-3 py-1 rounded-full ${s.tagClass} text-[10px] font-extrabold uppercase tracking-wider`}
                      >
                        {s.tag}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-bold text-[#FAF5EC]">
                        <span className="w-2 h-2 rounded-full bg-[#8CD843] animate-pulse" />
                        {gearListings.length} Community Gear Listed
                      </span>
                    </div>
                    <h1 className="font-heading font-extrabold text-xl sm:text-3xl leading-tight">
                      {s.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#FAF5EC]/85 mt-2 leading-relaxed">
                      {s.subtitle}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <Link
                        to={s.ctaTo}
                        className="px-5 py-2.5 rounded-xl bg-[#F2B134] hover:bg-[#e5a425] text-[#134454] font-extrabold text-xs transition-colors shadow-sm"
                      >
                        {s.ctaLabel}
                      </Link>
                      <Link
                        to={s.secondaryTo}
                        className="px-5 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-[#FAF5EC] border border-white/20 font-bold text-xs transition-colors"
                      >
                        {s.secondaryLabel}
                      </Link>
                      <button
                        type="button"
                        onClick={() => triggerLoginIntro(true)}
                        className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#FAF5EC]/85 hover:text-white border border-white/15 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                        title="Preview Post-Login Brand Splash (?replayIntro=true)"
                      >
                        <span className="material-symbols-outlined text-[14px]">play_circle</span>
                        <span>Replay Intro</span>
                      </button>
                    </div>
                  </div>

                  <div className="hidden lg:flex items-center gap-4 bg-white/10 backdrop-blur-xs rounded-2xl p-5 border border-white/15 shrink-0">
                    <div className="text-right">
                      <span className="block text-[10px] uppercase tracking-wider text-[#FAF5EC]/75 font-bold">
                        {s.statTitle}
                      </span>
                      <span className={`font-heading font-extrabold text-2xl ${s.statColor}`}>
                        {s.statValue}
                      </span>
                    </div>
                    <div className="h-10 w-px bg-white/15" />
                    <div className="text-left">
                      <span className="block text-[10px] uppercase tracking-wider text-[#FAF5EC]/75 font-bold">
                        Live Gear
                      </span>
                      <span className="font-heading font-extrabold text-2xl text-[#FAF5EC]">
                        {gearListings.length}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
            {HERO_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSlide(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  slide === idx ? 'w-6 bg-[#F2B134]' : 'w-2 bg-white/40 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        </section>
      </StaggerItem>

      {/* 3. First-Gear Launchpad OR Real User-Uploaded Gear Grid */}
      {gearError && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-700 font-semibold flex items-center justify-between gap-3">
          <span>{gearError}</span>
          <button
            type="button"
            onClick={() => void loadGear()}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {loadingGear ? (
        <section className="max-w-3xl mx-auto w-full my-6 px-6 py-12 bg-white rounded-3xl border border-[#134454]/12 animate-pulse flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-200" />
          <div className="h-6 w-56 rounded bg-slate-200" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-200" />
          <div className="h-11 w-56 rounded-xl bg-slate-200 mt-2" />
        </section>
      ) : gearListings.length === 0 ? (
        /* Clean Single-Button First-Gear Launchpad */
        <section
          aria-label="List Your First Gear for Rent"
          className="w-full max-w-3xl mx-auto my-6 sm:my-10 px-6 py-12 bg-white rounded-3xl border-2 border-dashed border-[#28B49E]/45 shadow-sm text-center flex flex-col items-center gap-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#28B49E]/12 border border-[#28B49E]/30 text-[#134252] flex items-center justify-center shadow-xs">
            <span className="material-symbols-outlined text-[28px] text-[#28B49E]">
              add_a_photo
            </span>
          </div>

          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#134252] tracking-tight">
            Put Your Idle Gear to Work
          </h2>

          <p className="text-xs sm:text-sm text-[#1E2A2F]/70 max-w-lg leading-relaxed">
            Upload your camera, audio kit, tools, or gaming gear and start earning safely on Rentables.
          </p>

          <button
            type="button"
            onClick={handleOpenListGear}
            className="mt-2 inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-[#134252] hover:bg-[#195468] active:scale-[0.98] hover:-translate-y-0.5 text-white font-extrabold text-sm shadow-md hover:shadow-lg transition-all"
          >
            <span className="material-symbols-outlined text-[20px] text-[#F4A255]">
              add_circle
            </span>
            <span>List Your First Gear for Rent</span>
          </button>
        </section>
      ) : (
        /* Real User-Uploaded Gear Catalog */
        <section className="flex flex-col gap-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-extrabold text-xl sm:text-2xl text-[#134252]">
                Community Gear for Rent ({gearListings.length})
              </h2>
              <p className="text-xs text-[#1E2A2F]/65 mt-0.5">
                Real equipment uploaded by verified Rentables members
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenListGear}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#134252] hover:bg-[#195468] text-white text-xs font-extrabold shadow-xs transition-all"
            >
              <span className="material-symbols-outlined text-[16px] text-[#F4A255]">add</span>
              <span>+ List Another Gear</span>
            </button>
          </div>

          <StaggerReveal className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {gearListings.map((gear, idx) => {
              const isOwner = Boolean(authUser?.id && gear.user_id === authUser.id);
              return (
                <StaggerItem key={gear.id} slot="grid" index={idx}>
                  <GearListingCard
                    gear={gear}
                    isOwner={isOwner}
                    onDelete={(item) => void handleDeleteGear(item)}
                  />
                </StaggerItem>
              );
            })}
          </StaggerReveal>
        </section>
      )}
    </div>
  );
}
