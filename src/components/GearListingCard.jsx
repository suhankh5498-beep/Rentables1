import React from 'react';
import { Link } from 'react-router-dom';
import { useCart, normalizeGearForCart } from '../context/CartContext';

export default function GearListingCard({ gear, isOwner = false, onDelete }) {
  const { items, addToCart, updateRentalDays } = useCart();

  const cartItem = items.find((i) => i.id === gear.id) || null;
  const upfront = Math.ceil(Number(gear.price_per_day || 0) / 2);
  const coverImg =
    (Array.isArray(gear.images) && gear.images[0]) ||
    gear.image_url ||
    '/assets/images/asset_01.jpg';

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart(normalizeGearForCart(gear), 1, false, 1);
  };

  const handleDaysChange = (e, delta) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cartItem) return;
    updateRentalDays(gear.id, (cartItem.rentalDays || 1) + delta);
  };

  return (
    <article className="bg-white rounded-2xl border border-[#134252]/12 hover:border-[#28B49E]/60 shadow-xs hover:shadow-lg transition-all flex flex-col overflow-hidden h-full">
      <Link to={`/item/${gear.id}`} className="relative aspect-[4/3] bg-[#F8FAFC] overflow-hidden block">
        <img
          src={coverImg}
          alt={gear.title}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = '/assets/images/asset_01.jpg';
          }}
          className="w-full h-full object-cover"
        />
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#134252]/90 text-white text-[9px] font-bold uppercase tracking-wider">
          {gear.category}
        </span>
        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#28B49E] text-white text-[9px] font-extrabold">
          {gear.condition}
        </span>
      </Link>

      <div className="p-3.5 flex flex-col flex-1 justify-between gap-3">
        <div>
          <Link to={`/item/${gear.id}`} className="hover:text-[#28B49E] transition-colors">
            <h3 className="font-heading font-bold text-sm text-[#134252] line-clamp-2">
              {gear.title}
            </h3>
          </Link>
          <p className="text-[11px] text-slate-500 mt-1 truncate">
            Owner: <strong className="text-[#134252]">{gear.owner_name || 'Member'}</strong>
          </p>
          <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
            <span className="material-symbols-outlined text-[13px] text-[#28B49E]">
              location_on
            </span>
            <span className="truncate">{gear.pickup_location}</span>
          </p>
        </div>

        <div className="pt-2.5 border-t border-slate-100 flex flex-col gap-2.5">
          <div className="flex items-end justify-between gap-2">
            <div>
              <span className="font-heading font-extrabold text-base text-[#134252]">
                ₹{Number(gear.price_per_day || 0).toLocaleString('en-IN')}
              </span>
              <span className="text-[10px] text-slate-500 font-semibold">/day</span>
              <span className="block text-[10px] font-bold text-[#067D62]">
                Pay ₹{upfront.toLocaleString('en-IN')} upfront
              </span>
            </div>

            {isOwner && typeof onDelete === 'function' && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDelete(gear);
                }}
                title="Delete listing"
                className="p-1.5 rounded-lg bg-[#E2664B]/10 hover:bg-[#E2664B] text-[#E2664B] hover:text-white transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
              </button>
            )}
          </div>

          {cartItem ? (
            <div className="flex items-center justify-between gap-1.5">
              <div className="inline-flex items-center rounded-xl border border-[#134252]/20 bg-[#F8FAFC] overflow-hidden">
                <button
                  type="button"
                  onClick={(e) => handleDaysChange(e, -1)}
                  className="px-2 py-1.5 text-xs font-extrabold text-[#134252] hover:bg-slate-200"
                  aria-label="Decrease rental days"
                >
                  −
                </button>
                <span className="px-2 text-[11px] font-extrabold text-[#134252] whitespace-nowrap">
                  {cartItem.rentalDays || 1} Day{(cartItem.rentalDays || 1) > 1 ? 's' : ''}
                </span>
                <button
                  type="button"
                  onClick={(e) => handleDaysChange(e, 1)}
                  className="px-2 py-1.5 text-xs font-extrabold text-[#134252] hover:bg-slate-200"
                  aria-label="Increase rental days"
                >
                  +
                </button>
              </div>
              <Link
                to="/cart"
                onClick={(e) => e.stopPropagation()}
                className="flex-1 py-2 px-2.5 rounded-xl bg-[#28B49E] hover:bg-[#219986] text-white text-[11px] font-extrabold text-center whitespace-nowrap transition-colors"
              >
                Go to Bag →
              </Link>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              className="w-full py-2.5 px-3 rounded-xl bg-[#134252] hover:bg-[#28B49E] text-white font-extrabold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]">shopping_bag</span>
              <span>Add to Cart</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
