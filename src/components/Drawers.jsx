import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRentables, getRentalPricing } from '../context/RentablesContext';
import { useCart, getEffectiveUnitPrice } from '../context/CartContext';
import { useDeliveryLocation } from '../context/LocationContext';
import { buildGoogleMapsUrl } from '../utils/locationUtils';

export default function Drawers() {
  const {
    listings,
    bag,
    wishlist,
    drawer,
    closeDrawer,
    toasts,
    removeFromBag,
    updateBagDuration,
    checkoutBag,
    toggleWishlist,
    addToBag,
    user,
    login,
    showToast
  } = useRentables();

  const {
    items: cartItems,
    cartOpen,
    closeCart,
    updateQty,
    removeFromCart,
    clearCart,
    placeOrder,
    checkingOut: cartCheckingOut,
    lastOrderConfirmation,
    clearOrderConfirmation,
    totalItems,
    subtotal,
    savings
  } = useCart();

  const { activeAddress, openPicker } = useDeliveryLocation();

  const navigate = useNavigate();
  const [checkingOutBag, setCheckingOutBag] = useState(false);

  // Login Modal Form State
  const [loginName, setLoginName] = useState(user?.name || '');
  const [loginEmail, setLoginEmail] = useState(user?.email || '');
  const [loginPhone, setLoginPhone] = useState(user?.phone || '');
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    if (drawer === 'login') {
      setLoginName((prev) => prev || user?.name || '');
      setLoginEmail((prev) => prev || user?.email || '');
      setLoginPhone((prev) => prev || user?.phone || '');
    }
  }, [drawer, user]);

  // Legacy rental bag entries matched with live listings
  const validBagEntries = bag
    .map((entry) => ({
      ...entry,
      item: listings.find((l) => l.id === entry.itemId)
    }))
    .filter((e) => Boolean(e.item));

  let combinedTotal = 0;
  let combinedUpfront = 0;
  for (const e of validBagEntries) {
    const pricing = getRentalPricing(e.item.dailyRate, e.durationDays || 1);
    combinedTotal += pricing.totalFee;
    combinedUpfront += pricing.upfront50;
  }

  const wishlistItems = wishlist
    .map((id) => listings.find((l) => l.id === id))
    .filter(Boolean);

  const handleBagCheckout = async () => {
    setCheckingOutBag(true);
    try {
      await checkoutBag();
      navigate('/renter');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCheckingOutBag(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!loginName.trim() || !loginEmail.trim()) {
      showToast('Name and email are required.', 'error');
      return;
    }
    setLoggingIn(true);
    try {
      await login({
        name: loginName.trim(),
        email: loginEmail.trim(),
        phone: loginPhone.trim()
      });
      closeDrawer();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoggingIn(false);
    }
  };

  const anyOverlayOpen = Boolean(drawer) || cartOpen;

  return (
    <>
      {/* Backdrop */}
      {anyOverlayOpen && (
        <div
          onClick={() => {
            if (cartOpen) closeCart();
            if (drawer) closeDrawer();
          }}
          className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-xs"
        />
      )}

      {/* Upgraded Slide-Over Live Inventory Shopping Cart Drawer */}
      {cartOpen && (
        <aside className="fixed top-0 right-0 z-[80] w-full max-w-md h-full bg-[#F3F4F6] text-[#1E2A2F] border-l border-[#134454]/15 shadow-2xl flex flex-col">
          <div className="px-5 py-4 bg-[#134454] text-[#FAF5EC] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[#F2B134]">shopping_cart</span>
              <div>
                <h3 className="font-heading font-extrabold text-base leading-tight">
                  Shopping Cart ({totalItems})
                </h3>
                <p className="text-[10px] text-[#FAF5EC]/75 font-medium">
                  Real-time verified stock reservation
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-[#FAF5EC]/85"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close Cart"
                className="p-1.5 rounded-full hover:bg-white/10 text-[#FAF5EC]/80 hover:text-white"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
          </div>

          {/* Delivery Address Snapshot Banner */}
          <div className="px-4 py-3 bg-white border-b border-[#134454]/10 flex items-center justify-between gap-2.5 text-xs shrink-0">
            <div className="flex items-start gap-2 min-w-0">
              <span className="material-symbols-outlined text-[18px] text-[#28B49E] shrink-0 mt-0.5">
                location_on
              </span>
              {activeAddress ? (
                <div className="min-w-0">
                  <p className="font-extrabold text-[#134252] truncate">
                    {activeAddress.label}: {activeAddress.flat_details ? `${activeAddress.flat_details}, ` : ''}
                    {activeAddress.area || activeAddress.city}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {activeAddress.formatted_address}
                    {activeAddress.pincode ? ` • PIN ${activeAddress.pincode}` : ''}
                  </p>
                </div>
              ) : (
                <div className="min-w-0">
                  <p className="font-extrabold text-[#E2664B]">Delivery Address Required</p>
                  <p className="text-[10px] text-slate-500">
                    Pick your delivery pin to enable instant checkout
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => openPicker()}
              className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 text-[#134252] font-extrabold text-[11px] shrink-0"
            >
              {activeAddress ? 'Change' : 'Select Pin'}
            </button>
          </div>

          {/* Cart Items List or Order Confirmation */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {lastOrderConfirmation && cartItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#28B49E]/40 p-5 flex flex-col gap-3.5 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#EAF6EE] text-[#067D62] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-2xl">verified</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#067D62]">
                      Order Confirmed
                    </span>
                    <h4 className="font-heading font-extrabold text-sm text-[#134252]">
                      Courier Dispatched from Merchant Store
                    </h4>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs flex flex-col gap-1">
                  <span className="font-bold text-[#134252]">
                    Delivering to {lastOrderConfirmation.deliveryAddress?.label}:{' '}
                    {lastOrderConfirmation.deliveryAddress?.flat_details}
                  </span>
                  <span className="text-[11px] text-slate-600">
                    {lastOrderConfirmation.deliveryAddress?.formatted_address}
                  </span>
                  <a
                    href={buildGoogleMapsUrl(
                      lastOrderConfirmation.deliveryAddress?.latitude,
                      lastOrderConfirmation.deliveryAddress?.longitude
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#28B49E] hover:underline"
                  >
                    <span>Open Delivery Pin in Google Maps ↗</span>
                  </a>
                </div>

                <div className="text-xs text-[#134252] flex justify-between font-bold border-t border-slate-100 pt-2">
                  <span>{lastOrderConfirmation.items.length} item(s)</span>
                  <span>₹{Number(lastOrderConfirmation.totalAmount).toLocaleString('en-IN')}</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    clearOrderConfirmation();
                    closeCart();
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#134252] text-white font-extrabold text-xs"
                >
                  Continue Shopping
                </button>
              </div>
            ) : cartItems.length === 0 ? (
              <div className="text-center py-14 px-4 flex flex-col items-center gap-3 bg-white rounded-2xl border border-[#134454]/10">
                <div className="w-14 h-14 rounded-full bg-[#FAF5EC] flex items-center justify-center text-[#134454]/50">
                  <span className="material-symbols-outlined text-3xl">shopping_cart</span>
                </div>
                <p className="text-sm font-extrabold text-[#1E2A2F]">Your Cart is Empty</p>
                <p className="text-xs text-[#1E2A2F]/65 max-w-xs">
                  Add in-stock products from verified merchant stores. Stock updates live as soon as you place your order.
                </p>
                <Link
                  to="/browse"
                  onClick={closeCart}
                  className="mt-1 px-5 py-2.5 rounded-full bg-[#134454] hover:bg-[#0f3845] text-[#FAF5EC] text-xs font-extrabold transition-colors"
                >
                  Explore Live Catalog
                </Link>
              </div>
            ) : (
              cartItems.map((item) => {
                const unitPrice = getEffectiveUnitPrice(item);
                const hasDiscount =
                  item.discount_price != null &&
                  Number(item.discount_price) > 0 &&
                  Number(item.discount_price) < Number(item.price);
                const thumb =
                  (Array.isArray(item.images) && item.images[0]) ||
                  '/assets/rentables-logo.png';
                const maxStock = Math.max(1, Number(item.stock_quantity) || 1);
                const atMax = item.qty >= maxStock;

                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-white border border-[#134454]/10 flex gap-3 items-start shadow-xs"
                  >
                    <Link
                      to={`/item/${item.slug || item.id}`}
                      onClick={closeCart}
                      className="w-18 h-18 rounded-xl overflow-hidden bg-[#F3F4F6] shrink-0 border border-[#134454]/10"
                    >
                      <img
                        src={thumb}
                        alt={item.title}
                        className="w-18 h-18 object-cover"
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/item/${item.slug || item.id}`}
                          onClick={closeCart}
                          className="font-heading font-bold text-xs sm:text-sm text-[#1E2A2F] hover:text-[#134454] line-clamp-2"
                        >
                          {item.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="p-1 text-[#1E2A2F]/45 hover:text-[#D9674A] shrink-0"
                        >
                          <span className="material-symbols-outlined text-[17px]">delete</span>
                        </button>
                      </div>

                      <p className="text-[10px] font-bold text-[#067D62] mt-0.5 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[12px]">storefront</span>
                        <span className="truncate">{item.store_name || 'Verified Merchant'}</span>
                      </p>

                      <div className="flex items-baseline gap-1.5 mt-1.5">
                        <span className="font-heading font-extrabold text-sm text-[#1E2A2F]">
                          ₹{unitPrice.toLocaleString('en-IN')}
                        </span>
                        {hasDiscount && (
                          <span className="text-[11px] text-[#1E2A2F]/45 line-through">
                            ₹{Number(item.price).toLocaleString('en-IN')}
                          </span>
                        )}
                        <span className="text-[10px] text-[#1E2A2F]/55 ml-auto">
                          Stock: {maxStock}
                        </span>
                      </div>

                      {/* Quantity Stepper capped at stock_quantity */}
                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <div className="inline-flex items-center rounded-xl border border-[#134454]/20 bg-[#FAF5EC] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, item.qty - 1)}
                            aria-label="Decrease quantity"
                            className="w-8 h-8 flex items-center justify-center text-[#134454] hover:bg-[#134454]/10 font-extrabold"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              {item.qty <= 1 ? 'delete_outline' : 'remove'}
                            </span>
                          </button>
                          <span className="px-3 text-xs font-extrabold text-[#1E2A2F] min-w-[28px] text-center">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => updateQty(item.id, item.qty + 1)}
                            aria-label="Increase quantity"
                            className="w-8 h-8 flex items-center justify-center text-[#134454] hover:bg-[#134454]/10 disabled:opacity-35 disabled:cursor-not-allowed font-extrabold"
                          >
                            <span className="material-symbols-outlined text-[16px]">add</span>
                          </button>
                        </div>

                        <div className="text-right">
                          <span className="block text-xs font-extrabold text-[#134454]">
                            ₹{(unitPrice * item.qty).toLocaleString('en-IN')}
                          </span>
                          {atMax && (
                            <span className="block text-[9px] font-bold text-amber-700">
                              Max stock reached
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Cart Summary & Place Order Footer */}
          <div className="p-4 sm:p-5 bg-white border-t border-[#134454]/15 flex flex-col gap-3 shrink-0">
            {savings > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-[#067D62]/10 border border-[#067D62]/20 text-[#067D62] text-xs font-bold flex items-center justify-between">
                <span>Total Deal Savings</span>
                <span>−₹{savings.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="flex justify-between items-baseline">
              <div>
                <span className="block text-xs font-extrabold text-[#1E2A2F]">
                  Combined Subtotal
                </span>
                <span className="block text-[10px] text-[#1E2A2F]/55">
                  {totalItems} unit(s) • Instant stock deduction
                </span>
              </div>
              <span className="font-heading text-2xl font-extrabold text-[#134454]">
                ₹{subtotal.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  closeCart();
                  navigate('/cart');
                }}
                className="py-3.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 text-[#134252] font-extrabold text-xs sm:text-sm transition-colors"
              >
                View Bag
              </button>
              <button
                type="button"
                disabled={cartItems.length === 0}
                onClick={() => {
                  closeCart();
                  navigate('/checkout');
                }}
                className="py-3.5 rounded-xl bg-[#28B49E] hover:bg-[#219986] disabled:opacity-45 text-white font-extrabold text-xs sm:text-sm shadow-sm transition-colors flex items-center justify-center gap-1.5"
              >
                <span>Checkout →</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Legacy Rental Bag Slide-Over Drawer (Preserved for Rental Flow) */}
      {drawer === 'bag' && (
        <aside className="fixed top-0 right-0 z-[80] w-full max-w-md h-full bg-[#FAF5EC] text-[#1E2A2F] border-l border-[#14505C]/15 shadow-2xl flex flex-col">
          <div className="p-5 bg-[#14505C] text-[#FAF5EC] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#F2B134]">shopping_bag</span>
              <h3 className="font-heading font-extrabold text-base">
                Rental Bag ({validBagEntries.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              className="p-1.5 rounded-full hover:bg-white/10 text-[#FAF5EC]/80 hover:text-white"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
            {validBagEntries.length === 0 ? (
              <div className="text-center py-16 flex flex-col items-center gap-3">
                <span className="material-symbols-outlined text-4xl text-[#14505C]/40">
                  shopping_bag
                </span>
                <p className="text-sm font-bold text-[#1E2A2F]">Your Rental Bag is empty</p>
                <p className="text-xs text-[#1E2A2F]/65 max-w-xs">
                  Add verified LIVE gear from neighbors to lock in your 50% escrow reservation.
                </p>
                <Link
                  to="/browse"
                  onClick={closeDrawer}
                  className="mt-2 px-5 py-2.5 rounded-full bg-[#14505C] text-[#FAF5EC] text-xs font-extrabold"
                >
                  Browse Gear
                </Link>
              </div>
            ) : (
              validBagEntries.map(({ item, durationDays }) => {
                const pricing = getRentalPricing(item.dailyRate, durationDays || 1);
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-white border border-[#14505C]/10 flex gap-3 items-start shadow-xs"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#EFE7D6]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-bold text-xs text-[#1E2A2F] truncate">{item.title}</h4>
                        <button
                          type="button"
                          onClick={() => removeFromBag(item.id)}
                          className="text-[#1E2A2F]/50 hover:text-[#D9674A]"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-[#1E2A2F]/65 mt-0.5">
                        ₹{item.dailyRate}/day • Owner: {item.owner?.display_name || item.lenderName}
                      </p>
                      <div className="flex items-center justify-between mt-2.5">
                        <select
                          value={durationDays || 1}
                          onChange={(e) => updateBagDuration(item.id, e.target.value)}
                          className="bg-[#FAF5EC] border border-[#14505C]/15 text-[11px] font-bold text-[#1E2A2F] px-2 py-1 rounded-lg focus:outline-none"
                        >
                          <option value={1}>1 Day</option>
                          <option value={3}>3 Days</option>
                          <option value={7}>1 Week</option>
                          <option value={30}>1 Month</option>
                        </select>
                        <div className="text-right">
                          <span className="block text-[10px] text-[#14505C] font-extrabold">
                            Pay ₹{pricing.upfront50} upfront
                          </span>
                          <span className="block text-[10px] text-[#1E2A2F]/55">
                            Total ₹{pricing.totalFee}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-5 bg-white border-t border-[#14505C]/15 flex flex-col gap-3">
            <div className="flex justify-between text-xs text-[#1E2A2F]/75">
              <span>Combined Rental Total</span>
              <span className="font-bold text-[#1E2A2F]">₹{combinedTotal}</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-xs font-extrabold text-[#14505C]">Pay Now (50% Escrow)</span>
              <span className="text-xl font-extrabold text-[#14505C]">₹{combinedUpfront}</span>
            </div>
            <button
              type="button"
              disabled={validBagEntries.length === 0 || checkingOutBag}
              onClick={handleBagCheckout}
              className="w-full py-3.5 rounded-full bg-[#14505C] hover:bg-[#0f3f49] disabled:opacity-40 text-[#FAF5EC] font-extrabold text-sm transition-colors"
            >
              {checkingOutBag ? 'Booking Rentals...' : 'Confirm 50% Upfront Booking →'}
            </button>
          </div>
        </aside>
      )}

      {/* Wishlist Slide-Over Drawer */}
      {drawer === 'wishlist' && (
        <aside className="fixed top-0 right-0 z-[80] w-full max-w-md h-full bg-[#FAF5EC] text-[#1E2A2F] border-l border-[#14505C]/15 shadow-2xl flex flex-col">
          <div className="p-5 bg-[#134454] text-[#FAF5EC] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#D9674A]">favorite</span>
              <h3 className="font-heading font-extrabold text-base">
                Wishlist ({wishlist.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={closeDrawer}
              className="p-1.5 rounded-full hover:bg-white/10 text-[#FAF5EC]/80 hover:text-white"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
            {wishlist.length === 0 ? (
              <div className="text-center py-16 flex flex-col items-center gap-3">
                <span className="material-symbols-outlined text-4xl text-[#14505C]/40">
                  favorite_border
                </span>
                <p className="text-sm font-bold text-[#1E2A2F]">No Saved Gear Yet</p>
                <p className="text-xs text-[#1E2A2F]/65">
                  Tap the heart icon on any product card to save it here.
                </p>
              </div>
            ) : wishlistItems.length === 0 ? (
              <div className="text-center py-12 flex flex-col items-center gap-3">
                <p className="text-xs text-[#1E2A2F]/70">
                  {wishlist.length} item(s) saved. Browse the catalog to inspect or add them to your cart.
                </p>
                <Link
                  to="/browse"
                  onClick={closeDrawer}
                  className="px-4 py-2 rounded-full bg-[#134454] text-white text-xs font-bold"
                >
                  Go to Catalog
                </Link>
              </div>
            ) : (
              wishlistItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl bg-white border border-[#14505C]/10 flex gap-3 items-center shadow-xs"
                >
                  <img
                    src={item.imageUrl || '/assets/rentables-logo.png'}
                    alt={item.title}
                    className="w-16 h-16 rounded-xl object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <Link
                      to={`/item/${item.id}`}
                      onClick={closeDrawer}
                      className="font-bold text-xs text-[#1E2A2F] hover:text-[#14505C] truncate block"
                    >
                      {item.title}
                    </Link>
                    <p className="text-xs font-extrabold text-[#14505C] mt-0.5">
                      ₹{item.dailyRate}/day
                    </p>
                    <div className="flex gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => addToBag(item.id, 1, '1 Day')}
                        className="px-3 py-1 rounded-full bg-[#14505C] text-[#FAF5EC] text-[10px] font-extrabold"
                      >
                        Add to Bag
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleWishlist(item.id)}
                        className="px-2.5 py-1 rounded-full bg-[#EFE7D6] text-[#D9674A] text-[10px] font-bold"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* Account Sign-In Modal */}
      {drawer === 'login' && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 pointer-events-none">
          <div className="bg-[#FAF5EC] text-[#1E2A2F] w-full max-w-md rounded-3xl shadow-2xl border border-[#14505C]/20 overflow-hidden pointer-events-auto">
            <div className="bg-[#14505C] text-[#FAF5EC] p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[#F2B134]">verified_user</span>
                <div>
                  <h3 className="font-heading font-extrabold text-base">Sign In to RENTABLES</h3>
                  <p className="text-[11px] text-[#FAF5EC]/75">
                    Access your owner pipeline, rentals & admin tools
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="p-1.5 rounded-full hover:bg-white/10 text-[#FAF5EC]/80 hover:text-white"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleLoginSubmit} className="p-6 flex flex-col gap-4 text-xs">
              <div>
                <label className="block font-bold text-[#14505C] uppercase tracking-wider text-[10px] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm text-[#1E2A2F] focus:outline-none focus:border-[#14505C]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#14505C] uppercase tracking-wider text-[10px] mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm text-[#1E2A2F] focus:outline-none focus:border-[#14505C]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#14505C] uppercase tracking-wider text-[10px] mb-1">
                  Phone Number (Optional)
                </label>
                <input
                  type="tel"
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#14505C]/20 text-sm text-[#1E2A2F] focus:outline-none focus:border-[#14505C]"
                />
              </div>

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-3.5 rounded-full bg-[#14505C] hover:bg-[#0f3f49] disabled:opacity-50 text-[#FAF5EC] font-extrabold text-sm transition-colors mt-1"
              >
                {loggingIn ? 'Signing in...' : 'Continue →'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Toast Container */}
      <div className="fixed bottom-20 md:bottom-5 right-4 sm:right-5 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => {
          const badgeColors =
            t.type === 'error'
              ? 'border-[#D9674A] bg-[#2D1510] text-white'
              : t.type === 'success'
              ? 'border-[#8CD843] bg-[#134454] text-[#FAF5EC]'
              : 'border-[#F2B134] bg-[#1E2A2F] text-[#FAF5EC]';
          const icon =
            t.type === 'error' ? 'error' : t.type === 'success' ? 'check_circle' : 'info';
          return (
            <div
              key={t.id}
              className={`pointer-events-auto border-l-4 ${badgeColors} px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold flex items-center gap-2.5`}
            >
              <span className="material-symbols-outlined text-[18px] text-[#F2B134] shrink-0">
                {icon}
              </span>
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}
