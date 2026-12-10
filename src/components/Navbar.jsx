import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  MapPin,
  Heart,
  ShoppingBag,
  PlusCircle,
  ShieldCheck,
  Bell,
  ChevronDown,
  X,
  LogIn,
  LogOut,
  PlayCircle,
  Store,
  ReceiptText,
  Headset,
  Home,
  LayoutGrid,
  PackageCheck
} from 'lucide-react';
import { useRentables } from '../context/RentablesContext';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useDeliveryLocation } from '../context/LocationContext';
import { fetchPendingApprovalCount, subscribeToGearListings } from '../services/gearService';
import { StaggerItem } from './StaggerReveal';

const SEARCH_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'audio', label: 'Audio' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'camping', label: 'Camping' },
  { id: 'tools', label: 'Tools' },
  { id: 'gaming', label: 'Gaming' }
];

export default function Navbar() {
  const { wishlist, setDrawer, showToast, triggerLoginIntro } = useRentables();
  const { user: authUser, profile, isAdmin, isKycVerified, signOut } = useAuth();
  const { activeAddress, openPicker } = useDeliveryLocation();
  const { totalItems, openCart } = useCart();

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setPendingApprovalsCount(0);
      return undefined;
    }
    let active = true;
    const loadCount = async () => {
      const count = await fetchPendingApprovalCount();
      if (active) setPendingApprovalsCount(count);
    };
    void loadCount();
    const unsubscribe = subscribeToGearListings(() => {
      void loadCount();
    });
    const onFocus = () => {
      void loadCount();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', onFocus);
    };
  }, [isAdmin]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const displayName =
    profile?.full_name ||
    authUser?.user_metadata?.full_name ||
    authUser?.user_metadata?.name ||
    authUser?.email?.split('@')[0] ||
    'Member';
  const displayAvatar =
    profile?.avatar_url || authUser?.user_metadata?.avatar_url || authUser?.user_metadata?.picture || '';
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'R';

  const handleLogoutClick = async () => {
    setProfileMenuOpen(false);
    try {
      await signOut();
      showToast('Signed out cleanly.', 'info');
      navigate('/login', { replace: true });
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);

  const [searchCat, setSearchCat] = useState(searchParams.get('category') || 'all');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');

  useEffect(() => {
    setSearchCat(searchParams.get('category') || 'all');
    setSearchQuery(searchParams.get('q') || '');
  }, [location.search]);

  const pathname = location.pathname;
  const isHome = pathname === '/' || pathname === '/home';
  const isBrowse = pathname === '/browse' || pathname === '/map';
  const isMerchant = pathname === '/merchant';
  const isRenter = pathname === '/renter' || pathname === '/rentals';
  const isOwner = pathname === '/owner' || pathname === '/list';
  const isService = pathname === '/customer-service';

  const handleListProductClick = () => {
    if (!authUser) {
      navigate(`/login?redirect=${encodeURIComponent('/list-product')}`);
      return;
    }
    navigate('/list-product');
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchCat && searchCat !== 'all') params.set('category', searchCat);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    const qs = params.toString();
    navigate(qs ? `/browse?${qs}` : '/browse');
  };

  const deliverTopLabel = activeAddress?.label
    ? `Deliver to ${activeAddress.label}`
    : 'Deliver to';
  const deliverMainLabel = activeAddress
    ? activeAddress.area || activeAddress.city
    : 'Select Pin';
  const deliverTooltip = activeAddress
    ? `${activeAddress.formatted_address}${activeAddress.pincode ? ` (PIN ${activeAddress.pincode})` : ''}`
    : 'Click to drop your delivery pin on the map';

  return (
    <>
      <StaggerItem slot="header" className="sticky top-0 z-50">
        <header
          className={`transition-all duration-300 ease-expo border-b border-white/10 ${
            scrolled
              ? 'bg-[#0F3845]/95 backdrop-blur-md shadow-[0_8px_30px_-14px_rgba(13,49,61,0.45)]'
              : 'bg-[#134454]'
          }`}
        >
          {/* Primary Top Row */}
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center gap-2.5 sm:gap-4">
            {/* Brand Logo */}
            <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
              <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-[#FAF7F1] p-1.5 flex items-center justify-center border border-white/20 transition-transform duration-300 ease-expo group-hover:scale-105">
                <img
                  src="/assets/rentables-logo.png"
                  alt="Rentables"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="hidden sm:flex flex-col leading-none">
                <span className="font-heading font-bold text-base sm:text-[17px] tracking-[-0.03em] text-[#FAF5EC]">
                  RENTABLES
                </span>
                <span className="text-[9px] font-semibold tracking-[0.18em] uppercase text-[#F2B134] mt-0.5">
                  Verified Gear Exchange
                </span>
              </div>
            </Link>

            {/* Delivery Location Chip */}
            <button
              type="button"
              onClick={() => openPicker()}
              title={deliverTooltip}
              className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/15 text-left transition-all duration-200 active:scale-[0.98] shrink-0"
            >
              <MapPin className="w-4 h-4 text-[#F2B134] shrink-0" strokeWidth={2} />
              <div className="leading-tight">
                <span className="block text-[9px] text-[#FAF5EC]/70 font-medium tracking-wide uppercase">
                  {deliverTopLabel}
                </span>
                <span className="flex items-center gap-0.5 text-xs font-semibold text-[#FAF5EC] max-w-[125px] truncate">
                  <span className="truncate">{deliverMainLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#FAF5EC]/65 shrink-0" strokeWidth={2} />
                </span>
              </div>
            </button>

            {/* Search Bar */}
            <form
              onSubmit={handleSearchSubmit}
              className="flex-1 flex items-center h-10 bg-[#FAF7F1] rounded-xl overflow-hidden border border-white/20 focus-within:border-[#F2B134] focus-within:ring-2 focus-within:ring-[#F2B134]/30 transition-all"
            >
              <select
                value={searchCat}
                onChange={(e) => setSearchCat(e.target.value)}
                aria-label="Search Category"
                className="hidden sm:block h-full bg-[#EFEAE0] text-[#134454] text-xs font-semibold px-3 border-r border-[#134454]/10 focus:outline-none cursor-pointer"
              >
                {SEARCH_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search cameras, audio rigs, tools..."
                className="flex-1 h-full bg-transparent px-3.5 text-xs sm:text-sm text-[#162024] placeholder:text-[#536268]/70 focus:outline-none font-medium min-w-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="px-2 text-[#536268] hover:text-[#162024] transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={2} />
                </button>
              )}
              <button
                type="submit"
                aria-label="Search"
                className="h-full px-3.5 sm:px-4 bg-[#F2B134] hover:bg-[#E4A122] active:scale-[0.98] text-[#0D313D] flex items-center justify-center transition-all shrink-0"
              >
                <Search className="w-4 h-4" strokeWidth={2.25} />
              </button>
            </form>

            {/* Right Header Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* List a Product CTA */}
              <button
                type="button"
                onClick={handleListProductClick}
                aria-label="List a Product"
                title="List a Product"
                className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-all duration-200 active:scale-[0.98] bg-white/[0.08] hover:bg-white/[0.15] text-[#FAF5EC] border-white/15"
              >
                <PlusCircle className="w-4 h-4 text-[#F2B134]" strokeWidth={2} />
                <span>List Gear</span>
              </button>

              {/* Admin Approvals Notification Bell */}
              {isAdmin && (
                <Link
                  to="/admin/approvals"
                  aria-label="Admin Approvals"
                  title="Admin Approvals Queue"
                  className="relative p-2 rounded-xl bg-[#D9674A]/20 hover:bg-[#D9674A]/35 border border-[#D9674A]/40 text-[#FAF5EC] transition-all active:scale-[0.97]"
                >
                  <Bell className="w-4 h-4 text-[#F2B134]" strokeWidth={2} />
                  {pendingApprovalsCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D9674A] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                      {pendingApprovalsCount}
                    </span>
                  )}
                </Link>
              )}

              {/* Wishlist Button */}
              <button
                type="button"
                onClick={() => setDrawer('wishlist')}
                className="relative p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-[#FAF5EC] transition-all active:scale-[0.97]"
                aria-label="Wishlist"
              >
                <Heart className="w-4 h-4" strokeWidth={1.9} />
                {wishlist.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D9674A] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                    {wishlist.length}
                  </span>
                )}
              </button>

              {/* Cart Badge Button */}
              <button
                type="button"
                onClick={openCart}
                aria-label="Open Cart"
                className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F2B134] hover:bg-[#E4A122] active:scale-[0.98] text-[#0D313D] font-bold text-xs transition-all"
              >
                <ShoppingBag className="w-4 h-4" strokeWidth={2.1} />
                <span className="hidden sm:inline">Bag</span>
                <span className="min-w-[19px] h-[19px] px-1 rounded-full bg-[#0D313D] text-[#FAF5EC] text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {totalItems}
                </span>
              </button>

              {/* User Profile Menu / Sign In */}
              {authUser ? (
                <div className="relative" ref={profileMenuRef}>
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    aria-label="User account menu"
                    className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-[#FAF5EC] transition-all active:scale-[0.98]"
                  >
                    {displayAvatar ? (
                      <img
                        src={displayAvatar}
                        alt={displayName}
                        className="w-7 h-7 rounded-lg object-cover bg-white"
                      />
                    ) : (
                      <span className="w-7 h-7 rounded-lg bg-[#28B49E] text-white font-heading font-bold text-xs flex items-center justify-center">
                        {initials}
                      </span>
                    )}
                    <span className="hidden lg:inline text-xs font-semibold max-w-[96px] truncate">
                      {displayName}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#FAF5EC]/70" strokeWidth={2} />
                  </button>

                  {profileMenuOpen && (
                    <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl border border-[#134454]/15 shadow-elevated py-2 text-xs text-[#134454] z-[70] rbl-enter-up">
                      <div className="px-4 py-2.5 border-b border-[#134454]/10">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-heading font-bold text-sm truncate">{displayName}</p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                              isAdmin
                                ? 'bg-[#D9674A] text-white'
                                : 'bg-[#28B49E]/15 text-[#067D62]'
                            }`}
                          >
                            {isAdmin ? 'Admin' : 'Member'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#536268] truncate mt-0.5">{authUser.email}</p>
                        <Link
                          to="/kyc"
                          onClick={() => setProfileMenuOpen(false)}
                          className={`mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                            isKycVerified
                              ? 'bg-[#067D62]/10 text-[#067D62] border border-[#067D62]/20'
                              : 'bg-[#F2B134]/20 text-[#134454] border border-[#F2B134]/40 hover:bg-[#F2B134]/35'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                          <span>{isKycVerified ? 'KYC Verified' : 'KYC Pending — Verify Now'}</span>
                        </Link>
                      </div>
                      {isAdmin && (
                        <>
                          <Link
                            to="/admin/approvals"
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#D9674A]/8 hover:bg-[#D9674A]/15 text-[#D9674A] font-bold border-b border-[#134454]/10"
                          >
                            <span className="flex items-center gap-2.5">
                              <ShieldCheck className="w-4 h-4" strokeWidth={2} />
                              <span>Admin Approval</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#D9674A] text-white text-[10px] font-bold tabular-nums">
                              {pendingApprovalsCount}
                            </span>
                          </Link>
                          <Link
                            to="/admin/listings"
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#FAF7F1] text-[#134454] font-semibold"
                          >
                            <PackageCheck className="w-4 h-4 text-[#D9674A]" strokeWidth={1.9} />
                            <span>Admin Pipeline</span>
                          </Link>
                        </>
                      )}
                      <Link
                        to="/merchant"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#FAF7F1] font-semibold"
                      >
                        <Store className="w-4 h-4 text-[#067D62]" strokeWidth={1.9} />
                        <span>Merchant Portal</span>
                      </Link>
                      <Link
                        to="/renter"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#FAF7F1] font-semibold"
                      >
                        <ReceiptText className="w-4 h-4 text-[#134454]" strokeWidth={1.9} />
                        <span>My Rentals</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          triggerLoginIntro(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#FAF7F1] font-semibold text-left"
                      >
                        <PlayCircle className="w-4 h-4 text-[#F2B134]" strokeWidth={1.9} />
                        <span>Replay Brand Intro</span>
                      </button>
                      <div className="my-1 border-t border-[#134454]/10" />
                      <button
                        type="button"
                        onClick={handleLogoutClick}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#D9674A]/10 text-[#D9674A] font-bold text-left"
                      >
                        <LogOut className="w-4 h-4" strokeWidth={1.9} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to="/login"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#28B49E] hover:bg-[#219986] active:scale-[0.98] text-white font-bold text-xs whitespace-nowrap shrink-0 transition-all"
                >
                  <LogIn className="w-4 h-4" strokeWidth={2} />
                  <span>Sign In</span>
                </Link>
              )}
            </div>
          </div>

          {/* Second Row: Mobile Location + Editorial Nav Rail */}
          <div className="bg-[#0D313D] border-t border-white/10">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 h-9 flex items-center justify-between lg:justify-end gap-3 overflow-x-auto no-scrollbar text-[11px]">
              <button
                type="button"
                onClick={() => openPicker()}
                className="lg:hidden inline-flex items-center gap-1 text-[#F2B134] hover:text-white font-semibold whitespace-nowrap shrink-0"
              >
                <MapPin className="w-3.5 h-3.5" strokeWidth={2} />
                <span className="max-w-[130px] truncate">{deliverMainLabel}</span>
                <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
              <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0 font-medium" aria-label="Secondary Navigation">
                <Link
                  to="/#stores"
                  className="px-2.5 py-1 rounded-lg text-[#8CD843] hover:bg-white/[0.07] whitespace-nowrap flex items-center gap-1 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Stores</span>
                </Link>
                <Link
                  to="/merchant"
                  className={`px-2.5 py-1 rounded-lg whitespace-nowrap flex items-center gap-1 transition-colors ${
                    isMerchant
                      ? 'bg-white/12 text-[#F2B134] font-semibold'
                      : 'text-[#FAF5EC]/85 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" strokeWidth={1.9} />
                  <span>Merchant Portal</span>
                </Link>
                <Link
                  to="/renter"
                  className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-colors ${
                    isRenter
                      ? 'bg-white/12 text-[#F2B134] font-semibold'
                      : 'text-[#FAF5EC]/75 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  Rentals
                </Link>
                <Link
                  to="/owner"
                  className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-colors ${
                    isOwner
                      ? 'bg-white/12 text-[#F2B134] font-semibold'
                      : 'text-[#FAF5EC]/75 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  Owner Hub
                </Link>
                <Link
                  to="/customer-service"
                  className={`px-2.5 py-1 rounded-lg whitespace-nowrap flex items-center gap-1 transition-colors ${
                    isService
                      ? 'bg-white/12 text-[#F2B134] font-semibold'
                      : 'text-[#FAF5EC]/85 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Headset className="w-3.5 h-3.5 text-[#28B49E]" strokeWidth={1.9} />
                  <span>Customer Service</span>
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin/approvals"
                    className="px-2.5 py-1 rounded-lg text-[#F2B134] hover:bg-white/[0.07] whitespace-nowrap flex items-center gap-1.5 font-semibold transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Admin Approval</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-[#D9674A] text-white text-[10px] leading-none font-bold tabular-nums">
                      {pendingApprovalsCount}
                    </span>
                  </Link>
                )}
              </nav>
            </div>
          </div>
        </header>
      </StaggerItem>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#FAF7F1]/95 backdrop-blur-md border-t border-[#134454]/12 px-2 py-1.5 grid grid-cols-4 gap-1 text-[10px] font-semibold"
      >
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors ${
            isHome ? 'text-[#134454] bg-[#134454]/8 font-bold' : 'text-[#536268]'
          }`}
        >
          <Home className="w-5 h-5" strokeWidth={isHome ? 2.2 : 1.8} />
          <span>Home</span>
        </Link>

        <Link
          to="/browse"
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors ${
            isBrowse ? 'text-[#134454] bg-[#134454]/8 font-bold' : 'text-[#536268]'
          }`}
        >
          <LayoutGrid className="w-5 h-5" strokeWidth={isBrowse ? 2.2 : 1.8} />
          <span>Catalog</span>
        </Link>

        <button
          type="button"
          onClick={openCart}
          className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[#536268] active:bg-[#134454]/8 transition-colors"
        >
          <div className="relative">
            <ShoppingBag className="w-5 h-5" strokeWidth={1.8} />
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D9674A] text-white text-[9px] font-bold tabular-nums flex items-center justify-center">
                {totalItems}
              </span>
            )}
          </div>
          <span>Bag</span>
        </button>

        <button
          type="button"
          onClick={handleListProductClick}
          aria-label="List a Product"
          title="List a Product"
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[#134454] active:bg-[#134454]/8 transition-colors"
        >
          <PlusCircle className="w-5 h-5 text-[#067D62]" strokeWidth={2} />
          <span>List</span>
        </button>
      </nav>
    </>
  );
}
