import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useProductsFeed } from '../hooks/useLiveInventory';
import { fetchApprovedGearListings, subscribeToGearListings } from '../services/gearService';
import ProductCard from '../components/ProductCard';
import GearListingCard from '../components/GearListingCard';

const CATEGORY_OPTIONS = [
  { id: 'all', label: 'All Categories' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'audio', label: 'Audio' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'camping', label: 'Camping' },
  { id: 'tools', label: 'Tools' },
  { id: 'gaming', label: 'Gaming' }
];

export default function BrowsePage() {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);

  const [category, setCategory] = useState((searchParams.get('category') || 'all').toLowerCase());
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedStore, setSelectedStore] = useState(searchParams.get('store') || 'all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(searchParams.get('inStock') === 'true');
  const [maxPrice, setMaxPrice] = useState(250000);
  const [sortBy, setSortBy] = useState('relevance');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [approvedGear, setApprovedGear] = useState([]);

  const loadApprovedGear = useCallback(async () => {
    try {
      const rows = await fetchApprovedGearListings();
      setApprovedGear(rows);
    } catch {
      // Non-fatal fallback
    }
  }, []);

  useEffect(() => {
    void loadApprovedGear();
    const unsub = subscribeToGearListings(() => {
      void loadApprovedGear();
    });
    return () => unsub();
  }, [loadApprovedGear]);

  const { products, stores, loading, error, refresh, setFilters } = useProductsFeed({
    category: searchParams.get('category') || 'all',
    search: searchParams.get('q') || '',
    inStockOnly: searchParams.get('inStock') === 'true'
  });

  useEffect(() => {
    const nextCat = (searchParams.get('category') || 'all').toLowerCase();
    const nextQ = searchParams.get('q') || '';
    const nextStore = searchParams.get('store') || 'all';
    const nextInStock = searchParams.get('inStock') === 'true';

    setCategory(nextCat);
    setQuery(nextQ);
    setSelectedStore(nextStore);
    setInStockOnly(nextInStock);

    setFilters((prev) => ({
      ...prev,
      category: nextCat,
      search: nextQ,
      inStockOnly: nextInStock
    }));
  }, [location.search, setFilters]);

  // Extract unique brands from loaded products
  const brands = useMemo(() => {
    const set = new Set();
    for (const p of products) {
      if (p.brand && p.brand.trim()) set.add(p.brand.trim());
    }
    return Array.from(set).sort();
  }, [products]);

  // Dynamic price ceiling rounded nicely
  const priceCeiling = useMemo(() => {
    let maxFound = 50000;
    for (const p of products) {
      const val = Number(p.discount_price || p.price || 0);
      if (val > maxFound) maxFound = val;
    }
    return Math.ceil(maxFound / 5000) * 5000;
  }, [products]);

  useEffect(() => {
    setMaxPrice((prev) => (prev > priceCeiling ? priceCeiling : Math.max(prev, priceCeiling)));
  }, [priceCeiling]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      const pCat = (p.category || '').toLowerCase();
      if (category !== 'all' && pCat !== category) return false;

      if (selectedStore !== 'all') {
        const matchesStoreId = p.store_id === selectedStore || p.stores?.id === selectedStore;
        const matchesSlug = p.stores?.slug === selectedStore;
        if (!matchesStoreId && !matchesSlug) return false;
      }

      if (selectedBrand !== 'all' && (p.brand || '').trim() !== selectedBrand) return false;
      if (inStockOnly && Number(p.stock_quantity || 0) <= 0) return false;

      const effectivePrice =
        p.discount_price != null && Number(p.discount_price) > 0 && Number(p.discount_price) < Number(p.price)
          ? Number(p.discount_price)
          : Number(p.price || 0);
      if (effectivePrice > maxPrice) return false;

      if (q) {
        const hay = `${p.title || ''} ${p.brand || ''} ${p.category || ''} ${p.description || ''} ${
          p.stores?.store_name || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const getEff = (p) =>
      p.discount_price != null && Number(p.discount_price) > 0 && Number(p.discount_price) < Number(p.price)
        ? Number(p.discount_price)
        : Number(p.price || 0);

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => getEff(a) - getEff(b));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => getEff(b) - getEff(a));
    }
    if (sortBy === 'discount_desc') {
      return [...list].sort((a, b) => {
        const da = Number(a.price || 0) - getEff(a);
        const db = Number(b.price || 0) - getEff(b);
        return db - da;
      });
    }
    return list;
  }, [products, category, selectedStore, selectedBrand, inStockOnly, maxPrice, query, sortBy]);

  const resetFilters = () => {
    setCategory('all');
    setQuery('');
    setSelectedStore('all');
    setSelectedBrand('all');
    setInStockOnly(false);
    setMaxPrice(priceCeiling);
    setSortBy('relevance');
  };

  const renderFilterControls = () => (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between pb-3 border-b border-[#134454]/10">
        <h2 className="font-heading font-extrabold text-sm text-[#1E2A2F] flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-[#134454]">tune</span>
          <span>Filters</span>
        </h2>
        <button
          type="button"
          onClick={resetFilters}
          className="text-[11px] font-bold text-[#D9674A] hover:underline"
        >
          Reset All
        </button>
      </div>

      {/* Keyword */}
      <div>
        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134454] mb-1.5">
          Search Keyword
        </label>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Model, brand, store..."
          className="w-full px-3 py-2 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
        />
      </div>

      {/* In Stock Toggle */}
      <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF5EC] border border-[#134454]/15 cursor-pointer">
        <div>
          <span className="block text-xs font-extrabold text-[#134454]">In Stock Only</span>
          <span className="block text-[10px] text-[#1E2A2F]/60">Hide out-of-stock SKUs</span>
        </div>
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="w-4 h-4 accent-[#067D62] cursor-pointer"
        />
      </label>

      {/* Category */}
      <div>
        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134454] mb-2">
          Category
        </span>
        <div className="flex flex-col gap-1">
          {CATEGORY_OPTIONS.map((c) => (
            <label
              key={c.id}
              className={`flex items-center gap-2 text-xs cursor-pointer py-2 px-3 rounded-xl transition-all ${
                category === c.id
                  ? 'bg-[#134454] text-[#FAF5EC] font-bold'
                  : 'text-[#162024] hover:bg-[#FAF7F1]'
              }`}
            >
              <input
                type="radio"
                name="browse-cat"
                checked={category === c.id}
                onChange={() => setCategory(c.id)}
                className="sr-only"
              />
              <span>{c.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Store Filter */}
      {stores.length > 0 && (
        <div>
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134454] mb-1.5">
            Merchant Store
          </label>
          <select
            value={selectedStore}
            onChange={(e) => setSelectedStore(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#FAF7F1] border border-[#134454]/15 text-xs font-semibold text-[#162024] focus:outline-none focus:border-[#134454]"
          >
            <option value="all">All Verified Stores ({stores.length})</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.store_name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Brand Filter */}
      {brands.length > 0 && (
        <div>
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#134454] mb-1.5">
            Brand
          </label>
          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#FAF7F1] border border-[#134454]/15 text-xs font-semibold text-[#162024] focus:outline-none focus:border-[#134454]"
          >
            <option value="all">All Brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Max Price Slider */}
      <div>
        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#134454] mb-1.5">
          <span>Max Price</span>
          <span className="text-[#D9674A] text-xs">₹{maxPrice.toLocaleString('en-IN')}</span>
        </div>
        <input
          type="range"
          min={500}
          max={priceCeiling}
          step={500}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-[#134454]"
        />
        <div className="flex justify-between text-[10px] text-[#1E2A2F]/50 mt-0.5">
          <span>₹500</span>
          <span>₹{priceCeiling.toLocaleString('en-IN')}</span>
        </div>
      </div>
    </div>
  );

  const filteredApprovedGear = useMemo(() => {
    const q = query.trim().toLowerCase();
    return approvedGear.filter((g) => {
      if (g.listing_status !== 'approved') return false;
      const gCat = (g.category || '').toLowerCase();
      if (category !== 'all' && gCat !== category) return false;
      if (Number(g.price_per_day || 0) > maxPrice) return false;
      if (q) {
        const hay = `${g.title || ''} ${g.category || ''} ${g.description || ''} ${
          g.pickup_location || ''
        } ${g.owner_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [approvedGear, category, maxPrice, query]);

  const totalMatches = filteredProducts.length + filteredApprovedGear.length;

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-6 w-full flex-1 flex flex-col lg:flex-row gap-6 rbl-enter-up">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0">
        <div className="sticky top-[120px] bg-white rounded-2xl border border-[#134454]/12 p-5 shadow-xs">
          {renderFilterControls()}
        </div>
      </aside>

      {/* Main Catalog Area */}
      <section className="flex-1 flex flex-col gap-4 min-w-0">
        {/* Top Result Bar */}
        <div className="bg-white rounded-2xl border border-[#134454]/12 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div>
            <h1 className="font-heading font-bold text-lg sm:text-xl text-[#134454] tracking-[-0.02em]">
              {category === 'all'
                ? 'Live Multi-Vendor Catalog'
                : `${category.charAt(0).toUpperCase() + category.slice(1)} Store`}
            </h1>
            <p className="text-xs text-[#536268] tabular-nums mt-0.5">
              Showing <strong className="text-[#134454]">{filteredProducts.length}</strong> product(s) • Realtime stock enabled
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#134454]/20 text-xs font-bold text-[#134454] flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">tune</span>
              <span>{mobileFiltersOpen ? 'Hide Filters' : 'Filters'}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort products"
              className="px-3 py-2 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-xs font-bold text-[#1E2A2F] focus:outline-none"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="discount_desc">Biggest Savings</option>
            </select>
          </div>
        </div>

        {/* Mobile Expandable Filter Panel */}
        {mobileFiltersOpen && (
          <div className="lg:hidden bg-white rounded-2xl border border-[#134454]/15 p-4 shadow-sm">
            {renderFilterControls()}
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-700 font-semibold flex items-center justify-between">
            <span>Error loading products: {error}</span>
            <button
              type="button"
              onClick={refresh}
              className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold"
            >
              Retry
            </button>
          </div>
        )}

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="bg-white rounded-2xl border border-[#134454]/10 overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#E5E7EB]" />
                <div className="p-3.5 space-y-2.5">
                  <div className="h-3 w-20 bg-[#E5E7EB] rounded" />
                  <div className="h-4 w-full bg-[#E5E7EB] rounded" />
                  <div className="h-5 w-24 bg-[#E5E7EB] rounded" />
                  <div className="h-9 w-full bg-[#E5E7EB] rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : totalMatches === 0 ? (
          <div className="bg-white rounded-3xl border border-[#134454]/12 p-10 sm:p-12 text-center flex flex-col items-center gap-3 shadow-xs">
            <span className="material-symbols-outlined text-4xl text-[#134454]/40">search_off</span>
            <h2 className="font-heading font-bold text-lg text-[#1E2A2F]">
              No Matching Products Found
            </h2>
            <p className="text-xs text-[#1E2A2F]/65 max-w-md">
              Try clearing your filters, expanding your price slider, or listing new gear for approval.
            </p>
            <div className="flex flex-wrap justify-center gap-3 mt-2">
              <button
                type="button"
                onClick={resetFilters}
                className="px-5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#134454]/20 text-[#134454] text-xs font-extrabold"
              >
                Clear All Filters
              </button>
              <Link
                to="/list-product"
                className="px-5 py-2.5 rounded-xl bg-[#134454] text-[#FAF5EC] text-xs font-extrabold"
              >
                List a Product →
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {filteredApprovedGear.map((gear) => (
              <GearListingCard key={`gear-${gear.id}`} gear={gear} />
            ))}
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
