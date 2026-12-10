import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  const { user: authUser, profile, isAdmin, signOut } = useAuth();
  const { activeAddress, openPicker } = useDeliveryLocation();
  const { totalItems, openCart } = useCart();

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const profileMenuRef = useRef(null);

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
  const initials = displayName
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
      <header className="bg-[#134454] border-b border-white/15 shadow-md">
        {/* Primary Amazon-Inspired Top Row */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center gap-2.5 sm:gap-4">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0 group">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-white p-1 flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
              <img
                src="/assets/rentables-logo.png"
                alt="Rentables"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="hidden sm:flex flex-col leading-none">
              <span className="font-heading font-extrabold text-base sm:text-lg tracking-tight text-[#FAF5EC]">
                RENTABLES
              </span>
              <span className="text-[9px] font-bold tracking-[0.14em] uppercase text-[#F2B134]">
                Live Multi-Vendor Store
              </span>
            </div>
          </Link>

          {/* Delivery Location Chip */}
          <button
            type="button"
            onClick={() => openPicker()}
            title={deliverTooltip}
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-left transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[#F2B134] text-[18px]">
              location_on
            </span>
            <div className="leading-tight">
              <span className="block text-[9px] text-[#FAF5EC]/75 font-medium">
                {deliverTopLabel}
              </span>
              <span className="flex items-center gap-0.5 text-xs font-bold text-[#FAF5EC] max-w-[125px] truncate">
                <span className="truncate">{deliverMainLabel}</span>
                <span className="material-symbols-outlined text-[14px] text-[#FAF5EC]/70 shrink-0">
                  expand_more
                </span>
              </span>
            </div>
          </button>

          {/* Search Bar with Category Dropdown */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex-1 flex items-center h-10 bg-white rounded-xl overflow-hidden border-2 border-transparent focus-within:border-[#F2B134] transition-all shadow-xs"
          >
            <select
              value={searchCat}
              onChange={(e) => setSearchCat(e.target.value)}
              aria-label="Search Category"
              className="hidden sm:block h-full bg-[#F3F4F6] text-[#1E2A2F] text-xs font-bold px-2.5 border-r border-[#134454]/15 focus:outline-none cursor-pointer"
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
              placeholder="Search cameras, audio, electronics, tools..."
              className="flex-1 h-full bg-transparent px-3 text-xs sm:text-sm text-[#1E2A2F] placeholder:text-[#1E2A2F]/45 focus:outline-none font-medium min-w-0"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="px-2 text-[#1E2A2F]/45 hover:text-[#1E2A2F]"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
            <button
              type="submit"
              aria-label="Search"
              className="h-full px-3.5 sm:px-4 bg-[#F2B134] hover:bg-[#e5a425] text-[#134454] flex items-center justify-center transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">search</span>
            </button>
          </form>

          {/* Right Header Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* List a Product CTA */}
            <button
              type="button"
              onClick={handleListProductClick}
              aria-label="List a Product"
              title="List a Product"
              className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors bg-white/10 hover:bg-white/15 text-[#FAF5EC] border-white/15"
            >
              <span className="material-symbols-outlined text-[17px] text-[#F2B134]">
                add_circle
              </span>
              <span>List a Product</span>
            </button>

            {/* Admin Approvals Notification Bell (Admin Only) */}
            {isAdmin && (
              <Link
                to="/admin/approvals"
                aria-label="Admin Approvals"
                title="Admin Approvals Queue"
                className="relative p-2 rounded-xl bg-[#E2664B]/20 hover:bg-[#E2664B]/35 border border-[#E2664B]/40 text-[#FAF5EC] transition-colors"
              >
                <span className="material-symbols-outlined text-[20px] text-[#F4A255]">
                  notifications_active
                </span>
                {pendingApprovalsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E2664B] text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                    {pendingApprovalsCount}
                  </span>
                )}
              </Link>
            )}

            {/* Wishlist Button */}
            <button
              type="button"
              onClick={() => setDrawer('wishlist')}
              className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#FAF5EC] transition-colors"
              aria-label="Wishlist"
            >
              <span className="material-symbols-outlined text-[20px]">favorite</span>
              {wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D9674A] text-white text-[10px] font-extrabold flex items-center justify-center">
                  {wishlist.length}
                </span>
              )}
            </button>

            {/* Cart Badge Button */}
            <button
              type="button"
              onClick={openCart}
              aria-label="Open Cart"
              className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F2B134] hover:bg-[#e5a425] text-[#134454] font-extrabold text-xs transition-colors shadow-xs"
            >
              <span className="material-symbols-outlined text-[19px]">shopping_cart</span>
              <span className="hidden sm:inline">Cart</span>
              <span className="min-w-[19px] h-[19px] px-1 rounded-full bg-[#134454] text-[#FAF5EC] text-[10px] font-extrabold flex items-center justify-center">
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
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[#FAF5EC] transition-colors"
                >
                  {displayAvatar ? (
                    <img
                      src={displayAvatar}
                      alt={displayName}
                      className="w-7 h-7 rounded-lg object-cover bg-white"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-lg bg-[#28B49E] text-white font-heading font-extrabold text-xs flex items-center justify-center">
                      {initials}
                    </span>
                  )}
                  <span className="hidden lg:inline text-xs font-bold max-w-[96px] truncate">
                    {displayName}
                  </span>
                  <span className="material-symbols-outlined text-[16px] text-[#FAF5EC]/75">
                    expand_more
                  </span>
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 text-xs text-[#134252] z-[70]">
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-heading font-extrabold text-sm truncate">{displayName}</p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider shrink-0 ${
                            isAdmin
                              ? 'bg-[#E2664B] text-white'
                              : 'bg-[#28B49E]/15 text-[#134252]'
                          }`}
                        >
                          {isAdmin ? 'Admin' : 'Member'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{authUser.email}</p>
                    </div>
                    {isAdmin && (
                      <>
                        <Link
                          to="/admin/approvals"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#E2664B]/8 hover:bg-[#E2664B]/15 text-[#E2664B] font-extrabold border-b border-slate-100"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="material-symbols-outlined text-[17px]">
                              verified_user
                            </span>
                            <span>Admin Approval</span>
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#E2664B] text-white text-[10px] font-extrabold">
                            {pendingApprovalsCount}
                          </span>
                        </Link>
                        <Link
                          to="/admin/listings"
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#E2664B]/10 text-[#134252] font-bold"
                        >
                          <span className="material-symbols-outlined text-[17px] text-[#E2664B]">
                            admin_panel_settings
                          </span>
                          <span>Admin Pipeline</span>
                        </Link>
                      </>
                    )}
                    <Link
                      to="/merchant"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#F8FAFC] font-semibold"
                    >
                      <span className="material-symbols-outlined text-[17px] text-[#28B49E]">
                        storefront
                      </span>
                      <span>Merchant Portal</span>
                    </Link>
                    <Link
                      to="/renter"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#F8FAFC] font-semibold"
                    >
                      <span className="material-symbols-outlined text-[17px] text-[#134252]">
                        receipt_long
                      </span>
                      <span>My Rentals</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        triggerLoginIntro(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#F8FAFC] font-semibold text-left"
                    >
                      <span className="material-symbols-outlined text-[17px] text-[#F4A255]">
                        play_circle
                      </span>
                      <span>Replay Brand Intro</span>
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      onClick={handleLogoutClick}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-[#E2664B]/10 text-[#E2664B] font-bold text-left"
                    >
                      <span className="material-symbols-outlined text-[17px]">logout</span>
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white font-extrabold text-xs whitespace-nowrap shrink-0 transition-colors shadow-xs"
              >
                <span className="material-symbols-outlined text-[17px]">login</span>
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Second Row: Mobile Location Selector + Right-Aligned Quick Links Strip */}
        <div className="bg-[#0F3845] border-t border-white/10">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-9 flex items-center justify-between lg:justify-end gap-3 overflow-x-auto no-scrollbar text-xs">
            <button
              type="button"
              onClick={() => openPicker()}
              className="lg:hidden inline-flex items-center gap-1 text-[#F2B134] hover:text-white font-bold whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[15px]">location_on</span>
              <span className="max-w-[130px] truncate">{deliverMainLabel}</span>
              <span className="material-symbols-outlined text-[14px]">expand_more</span>
            </button>
            <div className="flex items-center gap-3.5 sm:gap-5 shrink-0 font-semibold">
              <Link
                to="/#stores"
                className="text-[#8CD843] hover:text-white whitespace-nowrap flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px]">verified</span>
                <span>Stores</span>
              </Link>
              <Link
                to="/merchant"
                className={`whitespace-nowrap flex items-center gap-1 ${
                  isMerchant ? 'text-[#F2B134] font-extrabold' : 'text-[#FAF5EC]/90 hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">inventory</span>
                <span>Merchant Portal</span>
              </Link>
              <Link
                to="/renter"
                className="text-[#FAF5EC]/75 hover:text-white whitespace-nowrap"
              >
                Rentals
              </Link>
              <Link
                to="/owner"
                className="text-[#FAF5EC]/75 hover:text-white whitespace-nowrap"
              >
                Owner Hub
              </Link>
              <Link
                to="/customer-service"
                className="text-[#FAF5EC]/85 hover:text-white whitespace-nowrap flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[14px] text-[#28B49E]">
                  support_agent
                </span>
                <span>Customer Service</span>
              </Link>
              {isAdmin && (
                <Link
                  to="/admin/approvals"
                  className="text-[#F4A255] hover:text-white whitespace-nowrap flex items-center gap-1.5 font-extrabold"
                >
                  <span className="material-symbols-outlined text-[14px]">verified_user</span>
                  <span>Admin Approval</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-[#E2664B] text-white text-[10px] leading-none font-extrabold">
                    {pendingApprovalsCount}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>
      </StaggerItem>

      {/* Android App-Like Fixed Bottom Navigation Bar (Mobile) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-[#134454]/15 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] px-2 py-1.5 grid grid-cols-4 gap-1 text-[10px] font-bold"
      >
        <Link
          to="/"
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors ${
            isHome ? 'text-[#134454] bg-[#FAF5EC]' : 'text-[#1E2A2F]/65'
          }`}
        >
          <span
            className="material-symbols-outlined text-[21px]"
            style={{ fontVariationSettings: isHome ? "'FILL' 1" : "'FILL' 0" }}
          >
            home
          </span>
          <span>Home</span>
        </Link>

        <Link
          to="/browse"
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors ${
            isBrowse ? 'text-[#134454] bg-[#FAF5EC]' : 'text-[#1E2A2F]/65'
          }`}
        >
          <span
            className="material-symbols-outlined text-[21px]"
            style={{ fontVariationSettings: isBrowse ? "'FILL' 1" : "'FILL' 0" }}
          >
            category
          </span>
          <span>Categories</span>
        </Link>

        <button
          type="button"
          onClick={openCart}
          className="relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#1E2A2F]/75 active:bg-[#FAF5EC] transition-colors"
        >
          <div className="relative">
            <span className="material-symbols-outlined text-[21px]">shopping_cart</span>
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D9674A] text-white text-[9px] font-extrabold flex items-center justify-center">
                {totalItems}
              </span>
            )}
          </div>
          <span>Cart</span>
        </button>

        <button
          type="button"
          onClick={handleListProductClick}
          aria-label="List a Product"
          title="List a Product"
          className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[#134454] active:bg-[#FAF5EC] transition-colors"
        >
          <span className="material-symbols-outlined text-[21px] text-[#28B49E]">add_circle</span>
          <span>List</span>
        </button>
      </nav>
    </>
  );
}
