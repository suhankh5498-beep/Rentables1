import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Trash2, ShoppingBag, ArrowRight, Minus, Plus } from 'lucide-react';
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
    <article className="rbl-card rounded-2xl flex flex-col overflow-hidden h-full group">
      <Link
        to={`/item/${gear.id}`}
        className="relative aspect-[4/3] bg-[#EFEAE0] overflow-hidden block border-b border-[#134454]/10"
      >
        <img
          src={coverImg}
          alt={gear.title}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = '/assets/images/asset_01.jpg';
          }}
          className="w-full h-full object-cover transition-transform duration-500 ease-expo group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D313D]/25 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#0D313D]/85 backdrop-blur-xs text-[#FAF5EC] text-[9px] font-bold uppercase tracking-[0.12em]">
          {gear.category}
        </span>
        <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#FAF7F1]/95 border border-[#134454]/15 text-[#067D62] text-[9px] font-bold uppercase tracking-wider">
          {gear.condition}
        </span>
      </Link>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div>
          <Link
            to={`/item/${gear.id}`}
            className="block group-hover:text-[#067D62] transition-colors"
          >
            <h3 className="font-heading font-bold text-sm text-[#162024] leading-snug line-clamp-2">
              {gear.title}
            </h3>
          </Link>
          <p className="text-[11px] text-[#536268] mt-1.5 truncate">
            Owner: <strong className="text-[#134454] font-semibold">{gear.owner_name || 'Member'}</strong>
          </p>
          <p className="text-[11px] text-[#536268] flex items-center gap-1 mt-0.5 truncate">
            <MapPin className="w-3.5 h-3.5 text-[#067D62] shrink-0" strokeWidth={2} />
            <span className="truncate">{gear.pickup_location}</span>
          </p>
        </div>

        <div className="pt-3 border-t border-[#134454]/10 flex flex-col gap-2.5">
          <div className="flex items-end justify-between gap-2">
            <div className="tabular-nums">
              <div className="flex items-baseline gap-1">
                <span className="font-heading font-bold text-base text-[#134454]">
                  ₹{Number(gear.price_per_day || 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[11px] text-[#536268] font-medium">/day</span>
              </div>
              <span className="block text-[10px] font-semibold text-[#067D62] mt-0.5">
                Pay ₹{upfront.toLocaleString('en-IN')} upfront (50%)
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
                aria-label="Delete listing"
                className="p-2 rounded-xl bg-[#D9674A]/10 hover:bg-[#D9674A] text-[#D9674A] hover:text-white transition-colors active:scale-[0.96]"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
          </div>

          {cartItem ? (
            <div className="flex items-center justify-between gap-1.5">
              <div className="inline-flex items-center rounded-xl border border-[#134454]/15 bg-[#FAF7F1] overflow-hidden">
                <button
                  type="button"
                  onClick={(e) => handleDaysChange(e, -1)}
                  className="p-2 text-[#134454] hover:bg-[#EFEAE0] transition-colors"
                  aria-label="Decrease rental days"
                >
                  <Minus className="w-3.5 h-3.5" strokeWidth={2.2} />
                </button>
                <span className="px-2 text-[11px] font-bold text-[#134454] whitespace-nowrap tabular-nums">
                  {cartItem.rentalDays || 1} Day{(cartItem.rentalDays || 1) > 1 ? 's' : ''}
                </span>
                <button
                  type="button"
                  onClick={(e) => handleDaysChange(e, 1)}
                  className="p-2 text-[#134454] hover:bg-[#EFEAE0] transition-colors"
                  aria-label="Increase rental days"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
                </button>
              </div>
              <Link
                to="/cart"
                onClick={(e) => e.stopPropagation()}
                className="flex-1 py-2 px-2.5 rounded-xl bg-[#067D62] hover:bg-[#056550] active:scale-[0.98] text-white text-[11px] font-bold text-center whitespace-nowrap transition-all inline-flex items-center justify-center gap-1 group/btn"
              >
                <span>Go to Bag</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
              </Link>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              className="w-full py-2.5 px-3 rounded-xl bg-[#134454] hover:bg-[#0D313D] active:scale-[0.98] text-[#FAF5EC] font-bold text-xs transition-all flex items-center justify-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#F2B134]" strokeWidth={2} />
              <span>Add to Cart</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
