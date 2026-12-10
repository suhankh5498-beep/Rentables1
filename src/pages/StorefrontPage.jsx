import React, { useState, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStorefront } from '../hooks/useLiveInventory';
import ProductCard from '../components/ProductCard';

export default function StorefrontPage() {
  const { slug } = useParams();
  const { store, products, loading, error, refresh } = useStorefront(slug);
  const [search, setSearch] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (inStockOnly && Number(p.stock_quantity || 0) <= 0) return false;
      if (q) {
        const hay = `${p.title || ''} ${p.brand || ''} ${p.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, search, inStockOnly]);

  const inStockCount = useMemo(
    () => products.filter((p) => Number(p.stock_quantity || 0) > 0).length,
    [products]
  );

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-8 w-full flex-1 flex flex-col gap-6">
        <div className="bg-white rounded-3xl h-44 border border-[#134454]/10 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white rounded-2xl h-64 border border-[#134454]/10 animate-pulse" />
          ))}
        </div>
      </main>
    );
  }

  if (error || !store) {
    return (
      <main className="max-w-xl mx-auto px-4 py-14 w-full flex-1">
        <div className="bg-white rounded-3xl p-8 text-center border border-[#134454]/15 shadow-sm flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-[#D9674A]">store_mall_directory</span>
          <h1 className="font-heading font-extrabold text-xl text-[#1E2A2F]">
            Storefront Not Found
          </h1>
          <p className="text-xs text-[#1E2A2F]/65">
            {error || `We couldn't find a merchant storefront at "${slug}".`}
          </p>
          <div className="flex gap-3 mt-2">
            <Link
              to="/"
              className="px-5 py-2.5 rounded-xl bg-[#134454] text-[#FAF5EC] text-xs font-extrabold"
            >
              Back to Home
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

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 w-full flex-1 flex flex-col gap-6">
      {/* Storefront Header Banner */}
      <section className="bg-gradient-to-r from-[#134454] to-[#1C5C6E] text-[#FAF5EC] rounded-3xl p-6 sm:p-8 shadow-md border border-[#134454]/20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white p-1.5 border-2 border-[#F2B134] overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
              {store.logo_url ? (
                <img
                  src={store.logo_url}
                  alt={store.store_name}
                  className="w-full h-full object-cover rounded-xl"
                />
              ) : (
                <span className="font-heading font-extrabold text-2xl text-[#134454]">
                  {(store.store_name || 'S').charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-heading font-extrabold text-2xl sm:text-3xl leading-tight">
                  {store.store_name}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#8CD843] text-[#134454] text-[10px] font-extrabold uppercase tracking-wider">
                  <span className="material-symbols-outlined text-[13px]">verified_user</span>
                  Verified Merchant
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#FAF5EC]/85 mt-1.5 max-w-2xl">
                {store.description ||
                  'Official storefront on RENTABLES with real-time verified inventory and instant order stock locking.'}
              </p>
              <div className="flex items-center gap-4 mt-3 text-xs font-bold text-[#F2B134]">
                <span>{products.length} Active Product(s)</span>
                <span className="text-white/30">•</span>
                <span className="text-[#8CD843]">{inStockCount} In Stock Now</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/browse"
              className="px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-[#FAF5EC] border border-white/20 text-xs font-bold"
            >
              All Stores
            </Link>
            <button
              type="button"
              onClick={refresh}
              className="px-4 py-2.5 rounded-xl bg-[#F2B134] hover:bg-[#e5a425] text-[#134454] text-xs font-extrabold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">refresh</span>
              <span>Sync Stock</span>
            </button>
          </div>
        </div>
      </section>

      {/* Store Filter Bar */}
      <section className="bg-white rounded-2xl border border-[#134454]/12 p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex-1 min-w-[200px] max-w-md relative">
          <span className="material-symbols-outlined text-[18px] text-[#1E2A2F]/45 absolute left-3 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search inside ${store.store_name}...`}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-[#134454] cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="w-4 h-4 accent-[#067D62]"
          />
          <span>In Stock Only</span>
        </label>
      </section>

      {/* Merchant Product Grid */}
      {filteredProducts.length === 0 ? (
        <section className="bg-white rounded-3xl p-10 text-center border border-[#134454]/12 flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-4xl text-[#134454]/35">inventory_2</span>
          <h2 className="font-heading font-bold text-lg text-[#1E2A2F]">
            No Products Matching Your Filter
          </h2>
          <p className="text-xs text-[#1E2A2F]/65">
            {products.length === 0
              ? 'This merchant has not published products yet.'
              : 'Try clearing your search or unchecking In Stock Only.'}
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </section>
      )}
    </main>
  );
}
