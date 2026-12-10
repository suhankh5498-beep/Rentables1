import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart, getEffectiveUnitPrice } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useRentables } from '../context/RentablesContext';
import { calculateSplitAmounts } from '../lib/upi';
import CheckoutStepper from '../components/CheckoutStepper';

export default function CartPage() {
  const {
    items,
    subtotal,
    totalDeposit,
    updateQty,
    updateRentalDays,
    removeFromCart
  } = useCart();
  const { user: authUser } = useAuth();
  const { toggleWishlist, showToast } = useRentables();
  const navigate = useNavigate();

  const deliveryFee = 0;
  const { total, upfront, balance } = calculateSplitAmounts(subtotal + deliveryFee);

  const handleProceed = () => {
    if (!authUser) {
      navigate('/login?redirect=%2Fcheckout');
      return;
    }
    navigate('/checkout');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex-1 flex flex-col">
      <CheckoutStepper activeStep={1} />

      <main className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-7 flex-1">
        {items.length === 0 ? (
          <div className="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 p-10 text-center shadow-xs flex flex-col items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-[#28B49E]/15 text-[#28B49E] flex items-center justify-center">
              <span className="material-symbols-outlined text-4xl">shopping_bag</span>
            </div>
            <h1 className="font-heading font-extrabold text-2xl text-[#134252]">
              Your Rentables Bag is Empty
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Add cameras, audio gear, tools, or gaming kits to rent with 50% upfront &amp; 50% after return.
            </p>
            <Link
              to="/browse"
              className="mt-2 px-6 py-3 rounded-xl bg-[#134252] hover:bg-[#195367] text-white font-extrabold text-xs sm:text-sm transition-colors"
            >
              Browse Live Gear →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Bag Items (~65%) */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h1 className="font-heading font-extrabold text-xl text-[#134252]">
                  My Bag ({items.length} item{items.length > 1 ? 's' : ''})
                </h1>
                <Link
                  to="/browse"
                  className="text-xs font-extrabold text-[#28B49E] hover:underline"
                >
                  + Continue Browsing
                </Link>
              </div>

              {items.map((item) => {
                const unitPrice = getEffectiveUnitPrice(item);
                const days = Math.max(1, Number(item.rentalDays) || 1);
                const qty = Math.max(1, Number(item.qty) || 1);
                const lineTotal = unitPrice * days * qty;
                const coverImg =
                  (Array.isArray(item.images) && item.images[0]) ||
                  '/assets/images/asset_01.jpg';

                return (
                  <article
                    key={item.id}
                    className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row gap-4"
                  >
                    <Link
                      to={`/item/${item.id}`}
                      className="w-full sm:w-32 h-36 sm:h-32 rounded-2xl overflow-hidden bg-[#F8FAFC] border border-slate-100 shrink-0"
                    >
                      <img
                        src={coverImg}
                        alt={item.title}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/assets/images/asset_01.jpg';
                        }}
                        className="w-full h-full object-cover"
                      />
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            {item.category && (
                              <span className="px-2 py-0.5 rounded bg-[#134252] text-white text-[9px] font-extrabold uppercase">
                                {item.category}
                              </span>
                            )}
                            {item.condition && (
                              <span className="px-2 py-0.5 rounded bg-[#28B49E]/15 text-[#0F766E] text-[9px] font-extrabold">
                                {item.condition}
                              </span>
                            )}
                          </div>
                          <Link to={`/item/${item.id}`} className="hover:text-[#28B49E]">
                            <h2 className="font-heading font-extrabold text-base text-[#134252] truncate">
                              {item.title}
                            </h2>
                          </Link>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Owner: <strong className="text-[#134252]">{item.store_name}</strong>
                            {item.pickup_location ? ` • ${item.pickup_location}` : ''}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-heading font-extrabold text-lg text-[#134252]">
                            ₹{lineTotal.toLocaleString('en-IN')}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            ₹{unitPrice.toLocaleString('en-IN')}/day
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-3">
                          {/* Rental Days Selector */}
                          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F8FAFC] overflow-hidden text-xs">
                            <span className="px-2.5 text-[10px] font-extrabold uppercase text-slate-500">
                              Days
                            </span>
                            <button
                              type="button"
                              onClick={() => updateRentalDays(item.id, days - 1)}
                              className="px-2.5 py-1.5 font-extrabold text-[#134252] hover:bg-slate-200"
                            >
                              −
                            </button>
                            <span className="px-2 font-extrabold text-[#134252]">
                              {days} Day{days > 1 ? 's' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateRentalDays(item.id, days + 1)}
                              className="px-2.5 py-1.5 font-extrabold text-[#134252] hover:bg-slate-200"
                            >
                              +
                            </button>
                          </div>

                          {/* Quantity Selector */}
                          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F8FAFC] overflow-hidden text-xs">
                            <span className="px-2.5 text-[10px] font-extrabold uppercase text-slate-500">
                              Qty
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, qty - 1)}
                              className="px-2.5 py-1.5 font-extrabold text-[#134252] hover:bg-slate-200"
                            >
                              −
                            </button>
                            <span className="px-2 font-extrabold text-[#134252]">{qty}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, qty + 1)}
                              className="px-2.5 py-1.5 font-extrabold text-[#134252] hover:bg-slate-200"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-xs font-bold">
                          <button
                            type="button"
                            onClick={() => {
                              toggleWishlist(item.id);
                              showToast('Saved to Wishlist!', 'info');
                            }}
                            className="text-[#134252] hover:text-[#28B49E]"
                          >
                            Save to Wishlist
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            className="text-[#E2664B] hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Right Column: Sticky Ajio-Style Order Details Card (~35%) */}
            <aside className="lg:col-span-4 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm sticky top-24 flex flex-col gap-4">
              <h2 className="font-heading font-extrabold text-base text-[#134252] uppercase tracking-wider">
                Order Details
              </h2>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Rental Subtotal</span>
                  <span className="font-bold text-[#134252]">
                    ₹{subtotal.toLocaleString('en-IN')}
                  </span>
                </div>
                {totalDeposit > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Refundable Security Deposit</span>
                    <span className="font-bold text-[#134252]">
                      ₹{totalDeposit.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee</span>
                  <span className="font-extrabold text-[#28B49E]">FREE</span>
                </div>
                <div className="pt-3 border-t border-slate-200 flex justify-between font-heading font-extrabold text-base text-[#134252]">
                  <span>Total Payable Amount</span>
                  <span>₹{total.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* 50/50 Rentables Split Box */}
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#28B49E]/35 p-4 flex flex-col gap-2.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-[#0F766E]">Pay Now / At Delivery (50%)</span>
                  <strong className="font-heading text-lg text-[#0F766E]">
                    ₹{upfront.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                  <span className="text-slate-600">Pay After Rental Ends (50%)</span>
                  <strong className="font-heading text-sm text-[#134252]">
                    ₹{balance.toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                onClick={handleProceed}
                className="w-full py-3.5 rounded-xl bg-[#134252] hover:bg-[#195367] text-white font-extrabold text-sm tracking-wide shadow-sm transition-colors"
              >
                PROCEED TO SHIPPING →
              </button>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
