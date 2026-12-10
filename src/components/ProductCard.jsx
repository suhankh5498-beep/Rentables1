import React from 'react';
import { Link } from 'react-router-dom';
import { formatStockStatus } from '../services/inventoryService';
import { useCart } from '../context/CartContext';
import { useRentables } from '../context/RentablesContext';
import { useDeliveryLocation } from '../context/LocationContext';

export default function ProductCard({ product, item }) {
  const data = product || item;
  const { addToCart } = useCart();
  const { wishlist, toggleWishlist, addToBag } = useRentables();
  const { activeAddress, getStoreEstimate } = useDeliveryLocation();

  if (!data) return null;

  const isLiveInventory =
    data.stock_quantity !== undefined ||
    data.store_id !== undefined ||
    data.price !== undefined;

  const title = data.title || 'Verified Product';
  const detailPath = `/item/${data.slug || data.id}`;
  const thumbnail =
    (Array.isArray(data.images) && data.images[0]) ||
    data.imageUrl ||
    '/assets/rentables-logo.png';

  const storeName =
    data.stores?.store_name ||
    data.store_name ||
    data.brand ||
    data.owner?.display_name ||
    data.lenderName ||
    'Verified Merchant';
  const storeSlug = data.stores?.slug || data.store_slug || '';

  const basePrice = Number(data.price ?? data.dailyRate ?? 0);
  const discountPrice =
    data.discount_price != null ? Number(data.discount_price) : null;
  const hasDiscount =
    discountPrice !== null && discountPrice > 0 && discountPrice < basePrice;
  const displayPrice = hasDiscount ? discountPrice : basePrice;
  const discountPct = hasDiscount
    ? Math.round(((basePrice - discountPrice) / basePrice) * 100)
    : 0;

  const stockInfo =
    typeof data.stock_quantity === 'number'
      ? formatStockStatus(data.stock_quantity, data.low_stock_threshold)
      : {
          label: 'In Stock — Ready',
          tone: 'in_stock',
          badgeClass: 'bg-[#067D62]/10 text-[#067D62] border-[#067D62]/25',
          inStock: true,
          isLow: false
        };

  const outOfStock = isLiveInventory && !stockInfo.inStock;
  const isWished = wishlist.includes(data.id);
  const deliveryEstimate =
    activeAddress && data.stores?.latitude != null ? getStoreEstimate(data.stores) : null;

  const stockBadgeColor =
    !stockInfo.inStock
      ? 'bg-red-50 text-red-700 border-red-200'
      : stockInfo.isLow
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-[#067D62]/10 text-[#067D62] border-[#067D62]/25';

  const handlePrimaryAction = (e) => {
    e.preventDefault();
    if (outOfStock) return;
    if (isLiveInventory) {
      addToCart(data, 1, true);
    } else {
      addToBag(data.id, 1, '1 Day');
    }
  };

  return (
    <article className="bg-white rounded-2xl border border-[#134454]/12 hover:border-[#134454]/35 shadow-xs hover:shadow-lg transition-all duration-200 flex flex-col overflow-hidden group">
      {/* Media Box */}
      <div className="relative aspect-[4/3] bg-[#F3F4F6] overflow-hidden">
        <Link to={detailPath} className="block w-full h-full">
          <img
            src={thumbnail}
            alt={title}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/assets/images/asset_01.jpg';
            }}
            className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
              outOfStock ? 'opacity-65 grayscale-[30%]' : ''
            }`}
          />
        </Link>

        {/* Top-left badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1 items-start pointer-events-none">
          {hasDiscount && (
            <span className="px-2 py-0.5 rounded-md bg-[#D9674A] text-white text-[10px] font-extrabold tracking-wide shadow-xs">
              {discountPct}% OFF
            </span>
          )}
          {data.category && (
            <span className="px-2 py-0.5 rounded-md bg-[#134454]/90 backdrop-blur-xs text-[#FAF5EC] text-[9px] font-bold uppercase tracking-wider">
              {data.category}
            </span>
          )}
        </div>

        {/* Wishlist toggle */}
        <button
          type="button"
          onClick={() => toggleWishlist(data.id)}
          aria-label={isWished ? 'Remove from Wishlist' : 'Save to Wishlist'}
          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 hover:bg-white text-[#1E2A2F] flex items-center justify-center shadow-sm transition-transform active:scale-95"
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              isWished ? 'text-[#D9674A]' : 'text-[#1E2A2F]/60'
            }`}
            style={{ fontVariationSettings: isWished ? "'FILL' 1" : "'FILL' 0" }}
          >
            favorite
          </span>
        </button>

        {outOfStock && (
          <div className="absolute inset-x-0 bottom-0 bg-[#1E2A2F]/80 text-white text-[10px] font-extrabold uppercase tracking-wider text-center py-1">
            Currently Out of Stock
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-3.5 flex flex-col flex-1 justify-between gap-2.5">
        <div className="flex flex-col gap-1.5">
          {/* Brand / Store Pill */}
          <div className="flex items-center justify-between gap-1.5">
            {storeSlug ? (
              <Link
                to={`/store/${storeSlug}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF5EC] border border-[#134454]/15 hover:border-[#134454]/40 text-[10px] font-bold text-[#134454] truncate max-w-full transition-colors"
              >
                <span className="material-symbols-outlined text-[12px] text-[#067D62] shrink-0">
                  verified
                </span>
                <span className="truncate">{storeName}</span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF5EC] border border-[#134454]/15 text-[10px] font-bold text-[#134454] truncate max-w-full">
                <span className="material-symbols-outlined text-[12px] text-[#067D62] shrink-0">
                  storefront
                </span>
                <span className="truncate">{storeName}</span>
              </span>
            )}
            {data.brand && data.stores?.store_name && data.brand !== data.stores.store_name && (
              <span className="text-[10px] font-semibold text-[#1E2A2F]/55 truncate shrink-0">
                {data.brand}
              </span>
            )}
          </div>

          {/* 2-line Title */}
          <Link to={detailPath} className="block">
            <h3 className="font-heading font-bold text-[13px] sm:text-sm text-[#1E2A2F] leading-snug line-clamp-2 min-h-[2.35rem] group-hover:text-[#134454] transition-colors">
              {title}
            </h3>
          </Link>
        </div>

        {/* Price + Stock Status + CTA */}
        <div className="flex flex-col gap-2 pt-2 border-t border-[#134454]/10">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-heading font-extrabold text-base sm:text-lg text-[#1E2A2F]">
              ₹{displayPrice.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <span className="text-xs text-[#1E2A2F]/45 line-through font-medium">
                ₹{basePrice.toLocaleString('en-IN')}
              </span>
            )}
            {!isLiveInventory && (
              <span className="text-[11px] text-[#1E2A2F]/60 font-medium">/day</span>
            )}
          </div>

          {/* Live Stock Status Pill */}
          <div
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold leading-tight ${stockBadgeColor}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                !stockInfo.inStock
                  ? 'bg-red-600'
                  : stockInfo.isLow
                  ? 'bg-amber-500 animate-pulse'
                  : 'bg-[#067D62]'
              }`}
            />
            <span className="truncate">{stockInfo.label}</span>
          </div>

          {deliveryEstimate && (
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[#134252]/75 truncate">
              <span className="material-symbols-outlined text-[13px] text-[#28B49E] shrink-0">
                local_shipping
              </span>
              <span className="truncate">{deliveryEstimate.distanceText}</span>
            </div>
          )}

          <button
            type="button"
            disabled={outOfStock}
            onClick={handlePrimaryAction}
            className={`w-full min-h-[38px] py-2 px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] shadow-xs ${
              outOfStock
                ? 'bg-[#F3F4F6] text-[#1E2A2F]/40 border border-[#1E2A2F]/10 cursor-not-allowed'
                : 'bg-[#F2B134] hover:bg-[#e5a425] text-[#134454]'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              {outOfStock ? 'production_quantity_limits' : 'add_shopping_cart'}
            </span>
            <span>{outOfStock ? 'Out of Stock' : isLiveInventory ? 'Add to Cart' : 'Add to Bag'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
