import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useProductDetail } from '../hooks/useLiveInventory';
import { formatStockStatus, createOrderRecord } from '../services/inventoryService';
import { useCart, normalizeGearForCart } from '../context/CartContext';
import { calculateSplitAmounts } from '../lib/upi';
import { useRentables } from '../context/RentablesContext';
import { useAuth } from '../context/AuthContext';
import { useDeliveryLocation } from '../context/LocationContext';
import { buildGoogleMapsUrl } from '../utils/locationUtils';
import { fetchGearListingById } from '../services/gearService';
import { RentablesAPI } from '../api/client';

function formatAttributeLabel(key) {
  return String(key || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatLogTime(iso) {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(iso);
  }
}

export default function ProductDetailPage() {
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const slugOrId = routeId || searchParams.get('id') || '';

  const { product, specs, store, logs, loading, error, refresh, buyNow } =
    useProductDetail(slugOrId);

  const { addToCart } = useCart();
  const navigate = useNavigate();
  const { wishlist, toggleWishlist, showToast, addToBag } = useRentables();
  const { user: authUser, profile, isAdmin } = useAuth();
  const { activeAddress, openPicker, getStoreEstimate } = useDeliveryLocation();

  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [gearDays, setGearDays] = useState(1);
  const [buying, setBuying] = useState(false);
  const [instantOrderPin, setInstantOrderPin] = useState(null);

  // Optional gear_listings or legacy rental fallback if itemId isn't in Supabase products
  const [gearItem, setGearItem] = useState(null);
  const [legacyItem, setLegacyItem] = useState(null);
  const [legacyChecked, setLegacyChecked] = useState(false);

  useEffect(() => {
    setActiveImgIdx(0);
    setQty(1);
    setGearItem(null);
    setLegacyItem(null);
    setLegacyChecked(false);
  }, [slugOrId]);

  useEffect(() => {
    if (!loading && !product && slugOrId && !legacyChecked) {
      let active = true;
      fetchGearListingById(slugOrId)
        .then((gear) => {
          if (active && gear) {
            setGearItem(gear);
            return null;
          }
          return RentablesAPI.getPublicListingDetail(slugOrId);
        })
        .then((res) => {
          if (active && res?.listing) setLegacyItem(res.listing);
        })
        .catch(() => {
          // Ignore if not found
        })
        .finally(() => {
          if (active) setLegacyChecked(true);
        });
      return () => {
        active = false;
      };
    }
    return undefined;
  }, [loading, product, slugOrId, legacyChecked]);

  const gallery = useMemo(() => {
    if (product) {
      return Array.isArray(product.images) && product.images.length > 0
        ? product.images
        : ['/assets/rentables-logo.png'];
    }
    if (legacyItem) {
      return Array.isArray(legacyItem.images) && legacyItem.images.length > 0
        ? legacyItem.images
        : [legacyItem.imageUrl || '/assets/rentables-logo.png'];
    }
    return ['/assets/rentables-logo.png'];
  }, [product, legacyItem]);

  useEffect(() => {
    if (product) {
      const max = Math.max(1, Number(product.stock_quantity) || 1);
      setQty((prev) => Math.min(prev, max));
    }
  }, [product]);

  const activeSpecs = specs || product?.product_specs || null;

  const customAttributeRows = useMemo(() => {
    const raw = activeSpecs?.custom_attributes;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    return Object.entries(raw).filter(
      ([, v]) => v !== null && v !== undefined && String(v).trim() !== ''
    );
  }, [activeSpecs]);

  const coreSpecRows = useMemo(() => {
    if (!activeSpecs) return [];
    return [
      { label: 'Material', value: activeSpecs.material },
      { label: 'Dimensions', value: activeSpecs.dimensions },
      { label: 'Weight', value: activeSpecs.weight },
      {
        label: 'Connectivity / Wireless Specs',
        value: activeSpecs.connectivity_or_wireless_specs
      },
      { label: 'Warranty', value: activeSpecs.warranty }
    ].filter((row) => row.value !== null && row.value !== undefined && String(row.value).trim() !== '');
  }, [activeSpecs]);

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-8 w-full flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-6 bg-white rounded-3xl h-[380px] border border-[#134454]/10" />
          <div className="lg:col-span-6 bg-white rounded-3xl h-[380px] border border-[#134454]/10 p-6 space-y-4">
            <div className="h-4 w-28 bg-[#E5E7EB] rounded" />
            <div className="h-8 w-3/4 bg-[#E5E7EB] rounded" />
            <div className="h-10 w-40 bg-[#E5E7EB] rounded" />
            <div className="h-12 w-full bg-[#E5E7EB] rounded-xl" />
          </div>
        </div>
      </main>
    );
  }

  // Graceful legacy rental item fallback
  if (!product && legacyItem) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full flex-1 flex flex-col gap-6">
        <nav className="flex items-center gap-2 text-xs text-[#1E2A2F]/65 font-semibold">
          <Link to="/" className="hover:text-[#134454]">
            Home
          </Link>
          <span>/</span>
          <Link to="/browse" className="hover:text-[#134454]">
            Browse
          </Link>
          <span>/</span>
          <span className="text-[#134454] font-bold truncate">{legacyItem.title}</span>
        </nav>

        <div className="bg-white rounded-3xl p-6 border border-[#134454]/12 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#F3F4F6]">
            <img
              src={gallery[0]}
              alt={legacyItem.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-between gap-4">
            <div>
              <span className="px-2.5 py-1 rounded-full bg-[#FAF5EC] text-[#134454] text-[10px] font-extrabold uppercase">
                {legacyItem.category} • Neighbor Rental
              </span>
              <h1 className="font-heading font-extrabold text-2xl text-[#1E2A2F] mt-2">
                {legacyItem.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#1E2A2F]/75 mt-2">
                {legacyItem.description}
              </p>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-heading font-extrabold text-3xl text-[#134454]">
                  ₹{legacyItem.dailyRate}
                </span>
                <span className="text-xs text-[#1E2A2F]/60">/day</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => addToBag(legacyItem.id, 1, '1 Day')}
              className="w-full py-3.5 rounded-xl bg-[#134454] text-[#FAF5EC] font-extrabold text-sm"
            >
              Add to Rental Bag
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (gearItem && !product) {
    const isOwner = Boolean(
      authUser?.id && (gearItem.owner_id === authUser.id || gearItem.user_id === authUser.id)
    );
    const canView = gearItem.listing_status === 'approved' || isOwner || isAdmin;

    if (!canView) {
      return (
        <main className="max-w-xl mx-auto px-4 py-14 w-full flex-1">
          <div className="bg-white rounded-3xl p-8 sm:p-10 border border-[#F4A255]/40 shadow-sm text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-4xl text-[#F4A255]">hourglass_top</span>
            <h1 className="font-heading font-extrabold text-xl text-[#134252]">
              This product is pending admin approval
            </h1>
            <p className="text-xs text-slate-600">
              Products submitted on Rentables remain hidden until approved by an Admin.
            </p>
            <Link
              to="/"
              className="mt-2 px-5 py-2.5 rounded-xl bg-[#134252] text-white text-xs font-extrabold"
            >
              Back to Home
            </Link>
          </div>
        </main>
      );
    }

    const gearPhotos =
      Array.isArray(gearItem.images) && gearItem.images.length > 0
        ? gearItem.images
        : gearItem.image_url
        ? [gearItem.image_url]
        : ['/assets/images/asset_01.jpg'];

    const dailyRate = Number(gearItem.price_per_day || 0);
    const totalRent = dailyRate * gearDays;
    const { upfront: upfrontNow, balance: balanceLater } = calculateSplitAmounts(totalRent);
    const depositAmt = Number(gearItem.security_deposit || 0);

    return (
      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8 w-full flex-1">
        <div className="mb-4">
          <Link
            to="/browse"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#134252] hover:text-[#28B49E] transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>Back to Browse</span>
          </Link>
        </div>

        {gearItem.listing_status !== 'approved' && (
          <div className="mb-4 px-4 py-3 rounded-2xl bg-[#F4A255]/20 border border-[#F4A255]/40 text-xs font-bold text-[#9A5B13] flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">visibility_off</span>
            <span>
              Status: {gearItem.listing_status === 'rejected' ? 'Rejected' : 'Pending Admin Approval'} — visible only to you and the Rentables Admin.
            </span>
          </div>
        )}
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-[#134252]/12 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
          <div className="flex flex-col gap-3">
            <img
              src={gearPhotos[activeImgIdx] || gearPhotos[0]}
              alt={gearItem.title}
              className="w-full aspect-square object-cover rounded-2xl bg-[#F8FAFC]"
            />
            {gearPhotos.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {gearPhotos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveImgIdx(i)}
                    className={`aspect-square rounded-xl overflow-hidden border-2 ${
                      activeImgIdx === i ? 'border-[#28B49E]' : 'border-slate-200'
                    }`}
                  >
                    <img src={src} alt={`${gearItem.title} ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#134252] text-white text-[10px] font-extrabold uppercase">
                  {gearItem.category}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#28B49E]/15 text-[#134252] text-[10px] font-extrabold">
                  {gearItem.condition}
                </span>
              </div>
              <h1 className="font-heading font-extrabold text-2xl text-[#134252] mt-3">
                {gearItem.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                {gearItem.description || 'Verified community gear available for rent.'}
              </p>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-heading font-extrabold text-3xl text-[#134252]">
                  ₹{dailyRate.toLocaleString('en-IN')}
                </span>
                <span className="text-xs text-slate-500">/day</span>
              </div>
              {depositAmt > 0 && (
                <p className="text-xs text-slate-500 font-semibold mt-1">
                  Refundable Security Deposit: ₹{depositAmt.toLocaleString('en-IN')}
                </p>
              )}
              <div className="mt-4 p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-100 text-xs space-y-1">
                <p>
                  <strong className="text-[#134252]">Owner:</strong> {gearItem.owner_name || 'Rentables Member'}
                </p>
                <p>
                  <strong className="text-[#134252]">Pickup:</strong> {gearItem.pickup_location}
                </p>
              </div>

              {/* Rental Duration Selector + Real-Time 50/50 Pricing */}
              <div className="mt-4 p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#134252]">
                    Rental Duration
                  </span>
                  <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setGearDays((d) => Math.max(1, d - 1))}
                      className="px-2.5 py-1 text-xs font-extrabold text-[#134252] hover:bg-slate-100"
                    >
                      −
                    </button>
                    <span className="px-2.5 text-xs font-extrabold text-[#134252]">
                      {gearDays} Day{gearDays > 1 ? 's' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGearDays((d) => Math.min(30, d + 1))}
                      className="px-2.5 py-1 text-xs font-extrabold text-[#134252] hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 7].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setGearDays(d)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                        gearDays === d
                          ? 'bg-[#134252] text-white'
                          : 'bg-white border border-slate-200 text-[#134252]'
                      }`}
                    >
                      {d} Day{d > 1 ? 's' : ''}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Total Rent</span>
                    <strong className="text-[#134252]">₹{totalRent.toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#0F766E] font-bold block">50% Upfront</span>
                    <strong className="text-[#0F766E]">₹{upfrontNow.toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">50% After</span>
                    <strong className="text-[#134252]">₹{balanceLater.toLocaleString('en-IN')}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Ajio-style Split CTAs */}
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => addToCart(normalizeGearForCart(gearItem), 1, false, gearDays)}
                  className="py-3.5 px-4 rounded-xl bg-[#134252] hover:bg-[#195367] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
                  <span>ADD TO BAG / CART</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addToCart(normalizeGearForCart(gearItem), 1, false, gearDays);
                    navigate('/checkout');
                  }}
                  className="py-3.5 px-4 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">bolt</span>
                  <span>RENT NOW</span>
                </button>
              </div>

              {/* Payment & Delivery Assurance Strip */}
              <div className="p-3 rounded-2xl bg-[#F8FAFC] border border-slate-200 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>Accepted: PhonePe • Google Pay • Paytm • COD</span>
                <span className="font-bold text-[#134252]">
                  Delivering to {activeAddress?.area || activeAddress?.city || 'Select Location'}{' '}
                  <button
                    type="button"
                    onClick={() => openPicker()}
                    className="text-[#28B49E] underline ml-1 font-extrabold"
                  >
                    Change
                  </button>
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error || !product) {
    return (
      <main className="max-w-xl mx-auto px-4 py-14 w-full flex-1">
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-[#134454]/15 shadow-sm text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-[#F4A255]">hourglass_top</span>
          <h1 className="font-heading font-extrabold text-xl text-[#1E2A2F]">
            This product is pending admin approval
          </h1>
          <p className="text-xs text-[#1E2A2F]/65">
            {error || 'This listing is either pending admin approval or no longer available.'}
          </p>
          <div className="flex gap-3 mt-2">
            <Link
              to="/browse"
              className="px-5 py-2.5 rounded-xl bg-[#134454] text-[#FAF5EC] text-xs font-extrabold"
            >
              Browse Catalog
            </Link>
            <button
              type="button"
              onClick={refresh}
              className="px-5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#134454]/20 text-[#134454] text-xs font-bold"
            >
              Retry
            </button>
          </div>
        </div>
      </main>
    );
  }

  const stockQty = Math.max(0, Number(product.stock_quantity) || 0);
  const stockInfo = formatStockStatus(stockQty, product.low_stock_threshold);
  const outOfStock = !stockInfo.inStock;

  const basePrice = Number(product.price) || 0;
  const discountPrice =
    product.discount_price != null ? Number(product.discount_price) : null;
  const hasDiscount =
    discountPrice !== null && discountPrice > 0 && discountPrice < basePrice;
  const effectivePrice = hasDiscount ? discountPrice : basePrice;
  const savingsAmount = hasDiscount ? basePrice - discountPrice : 0;
  const discountPct = hasDiscount ? Math.round((savingsAmount / basePrice) * 100) : 0;

  const resolvedStore = store || product.stores || null;
  const storeName = resolvedStore?.store_name || product.brand || 'Verified Merchant';
  const storeSlug = resolvedStore?.slug || '';
  const isWished = wishlist.includes(product.id);
  const storeEstimate = getStoreEstimate(resolvedStore);

  const stockToneClass = !stockInfo.inStock
    ? 'bg-red-50 border-red-200 text-red-700'
    : stockInfo.isLow
    ? 'bg-amber-50 border-amber-200 text-amber-800'
    : 'bg-[#067D62]/10 border-[#067D62]/25 text-[#067D62]';

  const handleBuyNow = async () => {
    if (outOfStock || buying) return;
    if (!activeAddress || !Number.isFinite(Number(activeAddress.latitude))) {
      showToast('Please select a delivery location pin before purchasing.', 'info');
      openPicker();
      return;
    }

    setBuying(true);
    try {
      await buyNow(qty);
      if (authUser?.id) {
        await createOrderRecord({
          userId: authUser.id,
          customerName: profile?.full_name || authUser.email?.split('@')[0] || 'Customer',
          customerEmail: authUser.email || '',
          storeId: resolvedStore?.id || product.store_id || null,
          items: [
            {
              id: product.id,
              title: product.title,
              qty,
              unit_price: effectivePrice,
              store_id: resolvedStore?.id || product.store_id || null,
              store_name: storeName
            }
          ],
          totalAmount: effectivePrice * qty,
          deliveryAddress: activeAddress
        });
      }
      setInstantOrderPin(activeAddress);
      showToast(
        `Order confirmed for ${qty} × "${product.title}"! Delivery pin saved.`,
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'Could not complete purchase.', 'error');
    } finally {
      setBuying(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7 w-full flex-1 flex flex-col gap-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs text-[#1E2A2F]/65 font-semibold overflow-x-auto no-scrollbar whitespace-nowrap">
        <Link to="/" className="hover:text-[#134454]">
          Home
        </Link>
        <span>/</span>
        {product.category && (
          <>
            <Link
              to={`/browse?category=${encodeURIComponent(product.category.toLowerCase())}`}
              className="capitalize hover:text-[#134454]"
            >
              {product.category}
            </Link>
            <span>/</span>
          </>
        )}
        <span className="text-[#134454] font-bold truncate max-w-[260px] sm:max-w-md">
          {product.title}
        </span>
      </nav>

      {/* Main Amazon-Style PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 6 Cols: Swipeable Mobile Gallery + Desktop Thumbnail Switcher */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-3 sm:p-4 border border-[#134454]/12 shadow-xs">
          {/* Mobile Swipeable Gallery */}
          <div className="md:hidden relative">
            <div className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-2xl bg-[#F3F4F6]">
              {gallery.map((img, idx) => (
                <div key={idx} className="w-full shrink-0 snap-center aspect-square relative">
                  <img
                    src={img}
                    alt={`${product.title} view ${idx + 1}`}
                    className="w-full h-full object-contain p-2"
                  />
                </div>
              ))}
            </div>
            {gallery.length > 1 && (
              <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-[#1E2A2F]/75 text-white text-[10px] font-bold">
                Swipe ({gallery.length} photos)
              </span>
            )}
          </div>

          {/* Desktop Main Image + Thumbnails */}
          <div className="hidden md:block">
            <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#F3F4F6] border border-[#134454]/10">
              <img
                src={gallery[activeImgIdx] || gallery[0]}
                alt={product.title}
                className="w-full h-full object-contain p-3"
              />
              {hasDiscount && (
                <span className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-[#D9674A] text-white text-xs font-extrabold shadow-xs">
                  {discountPct}% OFF
                </span>
              )}
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle Wishlist"
                className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 hover:bg-white shadow-md flex items-center justify-center"
              >
                <span
                  className={`material-symbols-outlined ${
                    isWished ? 'text-[#D9674A]' : 'text-[#1E2A2F]/65'
                  }`}
                  style={{ fontVariationSettings: isWished ? "'FILL' 1" : "'FILL' 0" }}
                >
                  favorite
                </span>
              </button>
            </div>

            {gallery.length > 1 && (
              <div className="flex gap-2.5 mt-3 overflow-x-auto no-scrollbar">
                {gallery.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImgIdx(idx)}
                    className={`w-20 h-16 rounded-xl overflow-hidden border-2 bg-[#F3F4F6] shrink-0 transition-all ${
                      activeImgIdx === idx
                        ? 'border-[#134454] ring-2 ring-[#F2B134]/50'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 6 Cols: Product Buy Box & Live Stock Counter */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-5 sm:p-7 border border-[#134454]/12 shadow-sm flex flex-col gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                {product.brand && (
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FAF5EC] border border-[#134454]/15 text-[#134454] text-[10px] font-extrabold uppercase tracking-wider">
                    {product.brand}
                  </span>
                )}
                {product.category && (
                  <span className="text-[11px] font-bold text-[#D9674A] uppercase tracking-wider">
                    {product.category}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className="md:hidden inline-flex items-center gap-1 text-xs font-bold text-[#1E2A2F]/70"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    isWished ? 'text-[#D9674A]' : ''
                  }`}
                  style={{ fontVariationSettings: isWished ? "'FILL' 1" : "'FILL' 0" }}
                >
                  favorite
                </span>
                <span>{isWished ? 'Saved' : 'Save'}</span>
              </button>
            </div>

            <h1 className="font-heading font-extrabold text-xl sm:text-2xl lg:text-3xl text-[#1E2A2F] mt-2 leading-tight">
              {product.title}
            </h1>

            {/* Clickable Sold by [Store Name] Link */}
            <div className="mt-3">
              {storeSlug ? (
                <Link
                  to={`/store/${storeSlug}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF5EC] hover:bg-[#EFE7D6] border border-[#134454]/15 transition-colors group"
                >
                  {resolvedStore?.logo_url ? (
                    <img
                      src={resolvedStore.logo_url}
                      alt={storeName}
                      className="w-5 h-5 rounded-md object-cover"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[16px] text-[#134454]">
                      storefront
                    </span>
                  )}
                  <span className="text-xs text-[#1E2A2F]/75">
                    Sold by{' '}
                    <strong className="text-[#134454] group-hover:underline">
                      {storeName}
                    </strong>
                  </span>
                  <span className="material-symbols-outlined text-[15px] text-[#067D62]">
                    verified
                  </span>
                  <span className="material-symbols-outlined text-[14px] text-[#134454]/60">
                    chevron_right
                  </span>
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#1E2A2F]/70">
                  <span className="material-symbols-outlined text-[15px] text-[#067D62]">
                    verified
                  </span>
                  Sold by <strong className="text-[#134454]">{storeName}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Pricing Block */}
          <div className="pt-4 border-t border-[#134454]/10 flex flex-col gap-1.5">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="font-heading font-extrabold text-3xl text-[#1E2A2F]">
                ₹{effectivePrice.toLocaleString('en-IN')}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-sm text-[#1E2A2F]/45 line-through font-semibold">
                    MRP ₹{basePrice.toLocaleString('en-IN')}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[#D9674A]/12 text-[#D9674A] text-xs font-extrabold">
                    Save ₹{savingsAmount.toLocaleString('en-IN')} ({discountPct}%)
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] text-[#1E2A2F]/60">
              Inclusive of all taxes • Real-time verified merchant inventory
            </p>
          </div>

          {/* Live Stock Counter (Realtime) */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${stockToneClass}`}
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  outOfStock
                    ? 'bg-red-600'
                    : stockInfo.isLow
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-[#067D62] animate-pulse'
                }`}
              />
              <div>
                <span className="block text-sm font-extrabold leading-tight">
                  {stockInfo.label}
                </span>
                <span className="block text-[10px] opacity-80 font-semibold mt-0.5">
                  Live Supabase Realtime Inventory Counter
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white/70 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
              {outOfStock ? 'Unavailable' : 'Ready'}
            </span>
          </div>

          {/* Description */}
          {product.description && (
            <p className="text-xs sm:text-sm text-[#1E2A2F]/80 leading-relaxed">
              {product.description}
            </p>
          )}

          {/* Delivery Location & Distance ETA Card */}
          <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#134454]/12 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="material-symbols-outlined text-[20px] text-[#28B49E] shrink-0 mt-0.5">
                local_shipping
              </span>
              <div className="min-w-0">
                {activeAddress ? (
                  <>
                    <p className="font-bold text-[#134252] truncate">
                      Deliver to {activeAddress.label}: {activeAddress.area || activeAddress.city}
                      {activeAddress.pincode ? ` (${activeAddress.pincode})` : ''}
                    </p>
                    <p className="text-[11px] text-[#067D62] font-semibold mt-0.5">
                      {storeEstimate.distanceText} • ETA: {storeEstimate.etaLabel}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-bold text-[#134252]">Select Delivery Location</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Drop your pin on the map to check courier distance &amp; express ETA.
                    </p>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => openPicker()}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#134252] font-extrabold text-[11px] shrink-0"
            >
              {activeAddress ? 'Change' : 'Pick Pin'}
            </button>
          </div>

          {instantOrderPin && (
            <div className="p-3.5 rounded-2xl bg-[#EAF6EE] border border-[#B7E1C7] text-xs flex items-center justify-between gap-3">
              <div>
                <p className="font-extrabold text-[#067D62]">Order Confirmed &amp; Pin Saved!</p>
                <p className="text-[11px] text-[#134252]">
                  {instantOrderPin.flat_details ? `${instantOrderPin.flat_details}, ` : ''}
                  {instantOrderPin.area || instantOrderPin.city}
                </p>
              </div>
              <a
                href={buildGoogleMapsUrl(instantOrderPin.latitude, instantOrderPin.longitude)}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl bg-white border border-[#067D62]/30 text-[#067D62] font-extrabold text-[11px] shrink-0"
              >
                Open Delivery Pin in Google Maps ↗
              </a>
            </div>
          )}

          {/* Quantity + Add to Cart + Buy Now */}
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex items-center gap-3">
              <span className="text-xs font-extrabold text-[#134454] uppercase tracking-wider">
                Quantity
              </span>
              <div className="inline-flex items-center rounded-xl border border-[#134454]/20 bg-[#F3F4F6] overflow-hidden">
                <button
                  type="button"
                  disabled={outOfStock || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-10 h-10 flex items-center justify-center text-[#134454] hover:bg-[#134454]/10 disabled:opacity-35 font-extrabold"
                >
                  <span className="material-symbols-outlined text-[18px]">remove</span>
                </button>
                <span className="px-4 text-sm font-extrabold text-[#1E2A2F] min-w-[36px] text-center">
                  {outOfStock ? 0 : qty}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || qty >= stockQty}
                  onClick={() => setQty((q) => Math.min(stockQty, q + 1))}
                  aria-label="Increase quantity"
                  className="w-10 h-10 flex items-center justify-center text-[#134454] hover:bg-[#134454]/10 disabled:opacity-35 font-extrabold"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                </button>
              </div>
              {!outOfStock && (
                <span className="text-[11px] font-semibold text-[#1E2A2F]/60">
                  Max {stockQty} available
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => addToCart(product, qty, true)}
                className="w-full py-3.5 px-4 rounded-xl bg-[#F2B134] hover:bg-[#e5a425] disabled:opacity-45 disabled:cursor-not-allowed text-[#134454] font-extrabold text-sm shadow-xs transition-all flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[19px]">add_shopping_cart</span>
                <span>Add to Cart</span>
              </button>

              <button
                type="button"
                disabled={outOfStock || buying}
                onClick={handleBuyNow}
                className="w-full py-3.5 px-4 rounded-xl bg-[#134454] hover:bg-[#0f3845] disabled:opacity-45 disabled:cursor-not-allowed text-[#FAF5EC] font-extrabold text-sm shadow-sm transition-all flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[19px]">bolt</span>
                <span>
                  {buying
                    ? 'Processing Order...'
                    : `Buy Now • ₹${(effectivePrice * (outOfStock ? 0 : qty)).toLocaleString('en-IN')}`}
                </span>
              </button>
            </div>
          </div>

          {/* Trust Highlights */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#134454]/10 text-center">
            <div className="p-2.5 rounded-xl bg-[#FAF5EC]">
              <span className="material-symbols-outlined text-[18px] text-[#067D62]">
                verified_user
              </span>
              <span className="block text-[10px] font-bold text-[#1E2A2F] mt-0.5">
                Verified Seller
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#FAF5EC]">
              <span className="material-symbols-outlined text-[18px] text-[#134454]">
                sync_lock
              </span>
              <span className="block text-[10px] font-bold text-[#1E2A2F] mt-0.5">
                Instant Stock Lock
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#FAF5EC]">
              <span className="material-symbols-outlined text-[18px] text-[#D9674A]">
                workspace_premium
              </span>
              <span className="block text-[10px] font-bold text-[#1E2A2F] mt-0.5">
                Spec Guaranteed
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Detailed Specifications & Materials Table + Live Inventory Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Detailed Specifications & Materials Table */}
        <section className="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 border border-[#134454]/12 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-heading font-extrabold text-lg text-[#1E2A2F] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#134454] text-[20px]">
                  fact_check
                </span>
                <span>Detailed Specifications & Materials</span>
              </h2>
              <p className="text-xs text-[#1E2A2F]/60">
                Technical data & material build verified by {storeName}
              </p>
            </div>
          </div>

          {coreSpecRows.length === 0 && customAttributeRows.length === 0 ? (
            <div className="p-5 rounded-2xl bg-[#F3F4F6] text-xs text-[#1E2A2F]/65">
              Detailed technical specifications have not been added for this SKU yet.
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden border border-[#134454]/12">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <tbody>
                  {coreSpecRows.map((row, idx) => (
                    <tr
                      key={row.label}
                      className={idx % 2 === 0 ? 'bg-[#FAF5EC]/70' : 'bg-white'}
                    >
                      <th className="py-3 px-4 font-bold text-[#134454] w-2/5 border-b border-[#134454]/10">
                        {row.label}
                      </th>
                      <td className="py-3 px-4 font-medium text-[#1E2A2F] border-b border-[#134454]/10">
                        {String(row.value)}
                      </td>
                    </tr>
                  ))}
                  {customAttributeRows.map(([k, v], idx) => (
                    <tr
                      key={k}
                      className={
                        (coreSpecRows.length + idx) % 2 === 0
                          ? 'bg-[#FAF5EC]/70'
                          : 'bg-white'
                      }
                    >
                      <th className="py-3 px-4 font-bold text-[#134454] w-2/5 border-b border-[#134454]/10">
                        {formatAttributeLabel(k)}
                      </th>
                      <td className="py-3 px-4 font-medium text-[#1E2A2F] border-b border-[#134454]/10">
                        {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent inventory_logs Activity Preview */}
        <section className="lg:col-span-5 bg-white rounded-3xl p-5 sm:p-6 border border-[#134454]/12 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-heading font-extrabold text-lg text-[#1E2A2F] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#067D62] text-[20px]">
                  history
                </span>
                <span>Live Stock Activity</span>
              </h2>
              <p className="text-xs text-[#1E2A2F]/60">
                Recent real-time inventory movements for this item
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#067D62]/10 text-[#067D62] text-[10px] font-extrabold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#067D62] animate-pulse" />
              Live
            </span>
          </div>

          {!logs || logs.length === 0 ? (
            <div className="p-5 rounded-2xl bg-[#F3F4F6] text-xs text-[#1E2A2F]/65">
              No recent stock movements recorded yet. Place an order or adjust inventory in the Merchant Portal to see real-time logs appear here.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {logs.slice(0, 8).map((log, i) => {
                const delta = Number(log.change_amount ?? log.delta ?? 0);
                const isPositive = delta > 0;
                const reason = log.reason || log.action || 'Stock update';
                return (
                  <div
                    key={log.id || i}
                    className="p-3 rounded-2xl bg-[#F3F4F6] border border-[#134454]/10 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-[#1E2A2F] block truncate capitalize">
                        {String(reason).replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] text-[#1E2A2F]/55">
                        {formatLogTime(log.created_at)}
                        {log.new_stock != null ? ` • New stock: ${log.new_stock}` : ''}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 ${
                        isPositive
                          ? 'bg-[#067D62]/15 text-[#067D62]'
                          : 'bg-[#D9674A]/15 text-[#D9674A]'
                      }`}
                    >
                      {isPositive ? `+${delta}` : delta}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
