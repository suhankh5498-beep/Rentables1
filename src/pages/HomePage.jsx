import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Cpu,
  Headphones,
  Camera,
  Tent,
  Wrench,
  Gamepad2,
  ArrowRight,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Plus,
  Camera as CameraPlus,
  CheckCircle2,
  Lock
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';
import {
  fetchApprovedGearListings,
  deleteGearListing,
  subscribeToGearListings
} from '../services/gearService';
import { StaggerReveal, StaggerItem, ScrollReveal } from '../components/StaggerReveal';
import GearListingCard from '../components/GearListingCard';

const CATEGORY_RAILS = [
  { id: 'all', label: 'All Deals', Icon: LayoutGrid },
  { id: 'electronics', label: 'Electronics', Icon: Cpu },
  { id: 'audio', label: 'Audio', Icon: Headphones },
  { id: 'cameras', label: 'Cameras', Icon: Camera },
  { id: 'camping', label: 'Camping', Icon: Tent },
  { id: 'tools', label: 'Tools', Icon: Wrench },
  { id: 'gaming', label: 'Gaming', Icon: Gamepad2 }
];

const HERO_SLIDES = [
  {
    id: 0,
    tag: 'PEER GEAR MARKETPLACE',
    tagClass: 'bg-[#F2B134] text-[#0D313D]',
    title: 'Access Over Ownership — Verified Local Gear.',
    subtitle:
      'Rent neighbor-owned cameras, audio rigs, tools, and gaming kits backed by 50/50 escrow protection and two-stage courier inspection.',
    ctaLabel: 'Explore Catalog',
    ctaTo: '/browse',
    secondaryLabel: 'Merchant Portal',
    secondaryTo: '/merchant',
    statTitle: 'Escrow Split',
    statValue: '50 / 50',
    statSub: 'Upfront + On Delivery',
    statColor: 'text-[#8CD843]'
  },
  {
    id: 1,
    tag: 'EARN FROM IDLE GEAR',
    tagClass: 'bg-[#28B49E] text-[#0D313D]',
    title: 'Turn Idle Equipment Into Recurring Income.',
    subtitle:
      'List your gear in minutes, keep 97.5% of every rental, and lend safely to Aadhaar KYC-verified neighbors.',
    ctaLabel: 'Browse Categories',
    ctaTo: '/browse',
    secondaryLabel: 'Manage Rentals',
    secondaryTo: '/renter',
    statTitle: 'Owner Payout',
    statValue: '97.5%',
    statSub: '2.5% Protection Fee',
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

  const activeSlide = HERO_SLIDES[slide];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 w-full flex-1 flex flex-col gap-7 pt-5 sm:pt-7 pb-14">
      {/* 1. Category Quick-Pills Rail */}
      <section
        aria-label="Categories"
        className="bg-white rounded-2xl border border-[#134454]/12 px-3 py-3 sm:px-5 sm:py-3.5 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2.5 overflow-x-auto no-scrollbar">
          {CATEGORY_RAILS.map(({ id, label, Icon }) => (
            <Link
              key={id}
              to={id === 'all' ? '/browse' : `/browse?category=${id}`}
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#FAF7F1] hover:bg-[#134454] border border-[#134454]/10 hover:border-[#134454] text-[#134454] hover:text-[#FAF5EC] group shrink-0 transition-all duration-200 ease-expo active:scale-[0.98]"
            >
              <Icon
                className="w-4 h-4 text-[#067D62] group-hover:text-[#F2B134] transition-colors shrink-0"
                strokeWidth={2}
              />
              <span className="text-xs font-semibold whitespace-nowrap">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* 2. Architectural Editorial Hero */}
      <StaggerItem slot="hero">
        <section className="relative rounded-3xl overflow-hidden bg-[#0D313D] text-[#FAF5EC] border border-[#134454]/30 shadow-elevated">
          {/* Architectural Grid + Ambient Radial Light */}
          <div className="absolute inset-0 rbl-grid-pattern pointer-events-none opacity-75" />
          <div
            className="absolute -top-24 -right-24 w-96 h-96 rounded-full pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(242, 177, 52, 0.16) 0%, rgba(40, 180, 158, 0.08) 45%, transparent 72%)'
            }}
          />

          <div className="relative z-10 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Editorial Rail */}
            <div className="lg:col-span-7 flex flex-col items-start">
              <div className="flex items-center gap-2.5 flex-wrap mb-4">
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full ${activeSlide.tagClass} text-[10px] font-bold uppercase tracking-[0.14em]`}
                >
                  {activeSlide.tag}
                </span>
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-medium text-[#FAF5EC]/90 tabular-nums">
                  <span className="w-2 h-2 rounded-full bg-[#8CD843] animate-pulse" />
                  {gearListings.length} Community Gear Live
                </span>
              </div>

              <h1 className="font-heading font-bold text-2xl sm:text-4xl lg:text-[42px] leading-[1.08] tracking-[-0.03em] text-[#FAF5EC] max-w-[20ch]">
                {activeSlide.title}
              </h1>

              <p className="text-xs sm:text-sm text-[#FAF5EC]/80 mt-4 leading-relaxed max-w-[58ch]">
                {activeSlide.subtitle}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to={activeSlide.ctaTo}
                  className="group inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F2B134] hover:bg-[#E4A122] active:scale-[0.98] text-[#0D313D] font-bold text-xs transition-all"
                >
                  <span>{activeSlide.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to={activeSlide.secondaryTo}
                  className="px-5 py-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] active:scale-[0.98] text-[#FAF5EC] border border-white/15 font-semibold text-xs transition-all"
                >
                  {activeSlide.secondaryLabel}
                </Link>
                <button
                  type="button"
                  onClick={() => triggerLoginIntro(true)}
                  className="px-3.5 py-3 rounded-xl bg-transparent hover:bg-white/[0.08] text-[#FAF5EC]/80 hover:text-white border border-white/10 font-medium text-xs inline-flex items-center gap-1.5 transition-all"
                  title="Preview Post-Login Brand Splash (?replayIntro=true)"
                >
                  <PlayCircle className="w-4 h-4 text-[#28B49E]" strokeWidth={1.9} />
                  <span>Replay Intro</span>
                </button>
              </div>
            </div>

            {/* Right Interactive Escrow & Verification Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-[#134454]/85 backdrop-blur-md border border-white/15 p-5 sm:p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#28B49E]" strokeWidth={2.2} />
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#FAF5EC]/85">
                      Rentables Escrow Protocol
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#28B49E]/20 text-[#8CD843] text-[10px] font-bold">
                    ACTIVE
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 tabular-nums">
                  <div className="rounded-xl bg-[#0D313D]/80 border border-white/10 p-3.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#FAF5EC]/60 font-semibold">
                      {activeSlide.statTitle}
                    </span>
                    <span className={`font-heading font-bold text-2xl mt-1 block ${activeSlide.statColor}`}>
                      {activeSlide.statValue}
                    </span>
                    <span className="block text-[10px] text-[#FAF5EC]/65 mt-0.5">
                      {activeSlide.statSub}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#0D313D]/80 border border-white/10 p-3.5">
                    <span className="block text-[10px] uppercase tracking-wider text-[#FAF5EC]/60 font-semibold">
                      Verified Gear
                    </span>
                    <span className="font-heading font-bold text-2xl mt-1 block text-[#FAF5EC]">
                      {gearListings.length}
                    </span>
                    <span className="block text-[10px] text-[#FAF5EC]/65 mt-0.5">
                      Admin-approved listings
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 text-[11px] text-[#FAF5EC]/80">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#8CD843] shrink-0" />
                    <span>Two-stage courier pickup &amp; return inspection</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-[#F2B134] shrink-0" />
                    <span>UPI QR / UTR &amp; Cash-on-Delivery 50/50 settlement</span>
                  </div>
                </div>

                {/* Slide Switcher */}
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-[10px] font-semibold text-[#FAF5EC]/55 uppercase tracking-wider tabular-nums">
                    0{slide + 1} / 0{HERO_SLIDES.length}
                  </span>
                  <div className="flex gap-1.5">
                    {HERO_SLIDES.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSlide(idx)}
                        aria-label={`Slide ${idx + 1}`}
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          slide === idx ? 'w-7 bg-[#F2B134]' : 'w-2 bg-white/30 hover:bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </StaggerItem>

      {/* 3. Editorial Asymmetric Trust Rail */}
      <ScrollReveal>
        <section
          aria-label="How Rentables Protects Every Rental"
          className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4"
        >
          <div className="md:col-span-5 bg-white rounded-2xl border border-[#134454]/12 p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#067D62]">
                01 / Identity &amp; Escrow
              </span>
              <ShieldCheck className="w-4 h-4 text-[#067D62]" strokeWidth={2} />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-[#134454]">
                50% Upfront, 50% on Handover
              </h2>
              <p className="text-xs text-[#536268] mt-1 leading-relaxed">
                Pay half via UPI QR or COD to reserve your dates; settle the remaining half only
                after inspecting the gear in person.
              </p>
            </div>
          </div>

          <div className="md:col-span-4 bg-[#FAF7F1] rounded-2xl border border-[#134454]/12 p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#134454]/70">
                02 / Quality Gate
              </span>
              <Sparkles className="w-4 h-4 text-[#F2B134]" strokeWidth={2} />
            </div>
            <div>
              <h2 className="font-heading font-bold text-base text-[#134454]">
                Admin-Reviewed Listings
              </h2>
              <p className="text-xs text-[#536268] mt-1 leading-relaxed">
                Every community upload is manually reviewed before going live so renters only see
                verified hardware.
              </p>
            </div>
          </div>

          <div className="md:col-span-3 bg-[#134454] text-[#FAF5EC] rounded-2xl border border-[#134454] p-5 flex flex-col justify-between gap-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2B134]">
              03 / Owner Yield
            </span>
            <div className="tabular-nums">
              <span className="font-heading font-bold text-2xl block text-white">97.5%</span>
              <p className="text-[11px] text-[#FAF5EC]/75 mt-1">
                Direct payout to gear owners after our flat 2.5% protection cut.
              </p>
            </div>
          </div>
        </section>
      </ScrollReveal>

      {/* 4. First-Gear Launchpad OR Real User-Uploaded Gear Grid */}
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
          <div className="w-14 h-14 rounded-2xl bg-[#EFEAE0]" />
          <div className="h-6 w-56 rounded bg-[#EFEAE0]" />
          <div className="h-4 w-80 max-w-full rounded bg-[#EFEAE0]" />
          <div className="h-11 w-56 rounded-xl bg-[#EFEAE0] mt-2" />
        </section>
      ) : gearListings.length === 0 ? (
        <ScrollReveal>
          <section
            aria-label="List Your First Gear for Rent"
            className="relative overflow-hidden w-full max-w-3xl mx-auto my-6 sm:my-10 px-6 py-14 bg-white rounded-3xl border border-[#134454]/15 shadow-tactile text-center flex flex-col items-center gap-4"
          >
            <div className="absolute inset-0 rbl-dot-grid opacity-45 pointer-events-none" />
            <div className="relative z-10 flex flex-col items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#067D62]/10 border border-[#067D62]/25 text-[#067D62] flex items-center justify-center">
                <CameraPlus className="w-7 h-7" strokeWidth={1.8} />
              </div>

              <h2 className="font-heading font-bold text-2xl sm:text-3xl text-[#134454] tracking-[-0.025em]">
                Put Your Idle Gear to Work
              </h2>

              <p className="text-xs sm:text-sm text-[#536268] max-w-[50ch] leading-relaxed">
                Upload your camera, audio kit, tools, or gaming gear and start earning safely on
                Rentables.
              </p>

              <button
                type="button"
                onClick={handleOpenListGear}
                className="mt-2 inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#134454] hover:bg-[#0D313D] active:scale-[0.98] text-[#FAF5EC] font-bold text-sm transition-all"
              >
                <Plus className="w-4 h-4 text-[#F2B134]" strokeWidth={2.4} />
                <span>List Your First Gear for Rent</span>
              </button>
            </div>
          </section>
        </ScrollReveal>
      ) : (
        <section className="flex flex-col gap-5 pt-1">
          <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-[#134454]/12">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#067D62] block mb-1">
                Verified Peer Inventory
              </span>
              <h2 className="font-heading font-bold text-xl sm:text-2xl text-[#134454] tracking-[-0.025em] tabular-nums">
                Community Gear for Rent ({gearListings.length})
              </h2>
              <p className="text-xs text-[#536268] mt-0.5">
                Real equipment uploaded and maintained by verified Rentables members
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenListGear}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#134454] hover:bg-[#0D313D] active:scale-[0.98] text-[#FAF5EC] text-xs font-bold transition-all"
            >
              <Plus className="w-4 h-4 text-[#F2B134]" strokeWidth={2.2} />
              <span>List Another Gear</span>
            </button>
          </div>

          <StaggerReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
