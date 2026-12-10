import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useMerchantPortal } from '../hooks/useLiveInventory';
import { formatStockStatus, fetchMerchantOrders } from '../services/inventoryService';
import { useRentables } from '../context/RentablesContext';
import { StaggerItem } from '../components/StaggerReveal';
import { buildGoogleMapsUrl } from '../utils/locationUtils';

const PRODUCT_CATEGORIES = [
  'Electronics',
  'Audio',
  'Cameras',
  'Camping',
  'Tools',
  'Gaming'
];

const EMPTY_PRODUCT_FORM = {
  id: '',
  title: '',
  slug: '',
  category: 'Electronics',
  brand: '',
  price: '',
  discount_price: '',
  stock_quantity: '10',
  low_stock_threshold: '5',
  is_active: true,
  description: '',
  imagesText: '',
  material: '',
  dimensions: '',
  weight: '',
  connectivity_or_wireless_specs: '',
  warranty: ''
};

export default function MerchantDashboardPage() {
  const { showToast } = useRentables();
  const {
    session,
    user,
    stores,
    selectedStoreId,
    setSelectedStoreId,
    products,
    logs,
    loading,
    busy,
    signIn,
    signUp,
    signOut,
    saveStore,
    saveProductAndSpecs,
    adjustStock,
    deleteProduct,
    refresh
  } = useMerchantPortal(showToast);

  // Auth form state
  const [authMode, setAuthMode] = useState('signin'); // 'signin' | 'signup'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authFullName, setAuthFullName] = useState('');
  const [authError, setAuthError] = useState('');

  // Dashboard tabs
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'editor' | 'store' | 'orders' | 'logs'
  const [merchantOrders, setMerchantOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const loadOrders = async (storeIdsList) => {
    setLoadingOrders(true);
    try {
      const rows = await fetchMerchantOrders(storeIdsList);
      setMerchantOrders(rows);
    } catch {
      // Ignore if offline/empty
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (session && stores.length > 0) {
      void loadOrders(stores.map((s) => s.id));
    }
  }, [session, stores]);

  // Store editor state
  const [creatingNewStore, setCreatingNewStore] = useState(false);
  const [storeForm, setStoreForm] = useState({
    id: '',
    store_name: '',
    slug: '',
    logo_url: '',
    description: ''
  });

  // Product + Specs editor state
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [customAttrs, setCustomAttrs] = useState([{ key: '', value: '' }]);

  // Custom stock inputs keyed by productId
  const [customStockInputs, setCustomStockInputs] = useState({});
  const [inventorySearch, setInventorySearch] = useState('');

  const selectedStore = useMemo(
    () => stores.find((s) => s.id === selectedStoreId) || null,
    [stores, selectedStoreId]
  );

  // If authenticated and no stores exist yet, steer to Store setup tab
  useEffect(() => {
    if (session && !loading && stores.length === 0) {
      setCreatingNewStore(true);
      setActiveTab('store');
    }
  }, [session, loading, stores.length]);

  // Populate storeForm when selectedStore changes
  useEffect(() => {
    if (creatingNewStore) {
      setStoreForm({
        id: '',
        store_name: '',
        slug: '',
        logo_url: '',
        description: ''
      });
      return;
    }
    if (selectedStore) {
      setStoreForm({
        id: selectedStore.id || '',
        store_name: selectedStore.store_name || '',
        slug: selectedStore.slug || '',
        logo_url: selectedStore.logo_url || '',
        description: selectedStore.description || ''
      });
    }
  }, [selectedStore, creatingNewStore]);

  // Sync custom stock input values when products refresh
  useEffect(() => {
    const next = {};
    for (const p of products) {
      next[p.id] = String(p.stock_quantity ?? 0);
    }
    setCustomStockInputs(next);
  }, [products]);

  const storeProducts = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedStoreId && p.store_id !== selectedStoreId) return false;
      if (q) {
        const hay = `${p.title || ''} ${p.brand || ''} ${p.category || ''} ${p.slug || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedStoreId, inventorySearch]);

  const stats = useMemo(() => {
    const scoped = selectedStoreId
      ? products.filter((p) => p.store_id === selectedStoreId)
      : products;
    let totalUnits = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const p of scoped) {
      const qty = Number(p.stock_quantity) || 0;
      const threshold = Number(p.low_stock_threshold) || 5;
      totalUnits += qty;
      if (qty <= 0) outOfStockCount += 1;
      else if (qty <= threshold) lowStockCount += 1;
    }
    return {
      skuCount: scoped.length,
      totalUnits,
      lowStockCount,
      outOfStockCount
    };
  }, [products, selectedStoreId]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      if (authMode === 'signin') {
        await signIn({ email: authEmail, password: authPassword });
      } else {
        await signUp({
          email: authEmail,
          password: authPassword,
          fullName: authFullName
        });
      }
    } catch (err) {
      setAuthError(err?.message || 'Authentication failed.');
    }
  };

  const handleSaveStore = async (e) => {
    e.preventDefault();
    try {
      const saved = await saveStore({
        ...(storeForm.id ? { id: storeForm.id } : {}),
        store_name: storeForm.store_name,
        slug: storeForm.slug || undefined,
        logo_url: storeForm.logo_url || undefined,
        description: storeForm.description || undefined
      });
      setCreatingNewStore(false);
      if (saved?.id) {
        setSelectedStoreId(saved.id);
      }
      setActiveTab('inventory');
    } catch {
      // Handled via showToast in hook
    }
  };

  const startNewProduct = () => {
    setProductForm(EMPTY_PRODUCT_FORM);
    setCustomAttrs([{ key: '', value: '' }]);
    setActiveTab('editor');
  };

  const startEditProduct = (p) => {
    const s = p.product_specs || p.specs || {};
    const rawCustom =
      s.custom_attributes && typeof s.custom_attributes === 'object'
        ? Object.entries(s.custom_attributes).map(([key, value]) => ({
            key: String(key),
            value: String(value ?? '')
          }))
        : [];
    setProductForm({
      id: p.id,
      title: p.title || '',
      slug: p.slug || '',
      category: p.category || 'Electronics',
      brand: p.brand || '',
      price: p.price != null ? String(p.price) : '',
      discount_price: p.discount_price != null ? String(p.discount_price) : '',
      stock_quantity: p.stock_quantity != null ? String(p.stock_quantity) : '0',
      low_stock_threshold: p.low_stock_threshold != null ? String(p.low_stock_threshold) : '5',
      is_active: p.is_active !== false,
      description: p.description || '',
      imagesText: Array.isArray(p.images) ? p.images.join('\n') : '',
      material: s.material || '',
      dimensions: s.dimensions || '',
      weight: s.weight || '',
      connectivity_or_wireless_specs: s.connectivity_or_wireless_specs || '',
      warranty: s.warranty || ''
    });
    setCustomAttrs(rawCustom.length > 0 ? rawCustom : [{ key: '', value: '' }]);
    setActiveTab('editor');
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    const targetStoreId = selectedStoreId || stores[0]?.id;
    if (!targetStoreId) {
      showToast('Please create a storefront first.', 'error');
      setActiveTab('store');
      return;
    }

    const images = productForm.imagesText
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);

    const customAttributesObj = {};
    for (const row of customAttrs) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) {
        customAttributesObj[k] = v;
      }
    }

    try {
      await saveProductAndSpecs(
        targetStoreId,
        {
          ...(productForm.id ? { id: productForm.id } : {}),
          title: productForm.title,
          slug: productForm.slug || undefined,
          category: productForm.category,
          brand: productForm.brand,
          price: Number(productForm.price),
          discount_price:
            productForm.discount_price !== '' ? Number(productForm.discount_price) : null,
          stock_quantity: Number(productForm.stock_quantity) || 0,
          low_stock_threshold: Number(productForm.low_stock_threshold) || 5,
          is_active: productForm.is_active,
          description: productForm.description,
          images
        },
        {
          material: productForm.material,
          dimensions: productForm.dimensions,
          weight: productForm.weight,
          connectivity_or_wireless_specs: productForm.connectivity_or_wireless_specs,
          warranty: productForm.warranty,
          custom_attributes: customAttributesObj
        }
      );
      setProductForm(EMPTY_PRODUCT_FORM);
      setCustomAttrs([{ key: '', value: '' }]);
      setActiveTab('inventory');
    } catch {
      // Handled by hook toast
    }
  };

  const handleQuickStockAdjust = async (p, delta) => {
    const current = Number(p.stock_quantity) || 0;
    const next = Math.max(0, current + delta);
    if (next === current) return;
    try {
      await adjustStock({
        productId: p.id,
        storeId: p.store_id,
        newStock: next,
        previousStock: current,
        reason: delta > 0 ? 'Merchant Restock (+1)' : 'Merchant Adjustment (-1)'
      });
    } catch {
      // Handled by hook toast
    }
  };

  const handleSetCustomStock = async (p) => {
    const raw = customStockInputs[p.id];
    const parsed = Math.max(0, Math.floor(Number(raw)));
    if (!Number.isFinite(parsed)) {
      showToast('Enter a valid non-negative stock number.', 'error');
      return;
    }
    try {
      await adjustStock({
        productId: p.id,
        storeId: p.store_id,
        newStock: parsed,
        previousStock: Number(p.stock_quantity) || 0,
        reason: 'Merchant Custom Stock Update'
      });
    } catch {
      // Handled by hook toast
    }
  };

  const handleDeleteProduct = async (p) => {
    if (!window.confirm(`Delete "${p.title}" from your live inventory?`)) return;
    try {
      await deleteProduct(p.id, p.store_id);
    } catch {
      // Handled by hook toast
    }
  };

  // Auth Gate Screen
  if (!session) {
    return (
      <main className="max-w-5xl mx-auto px-3 sm:px-6 py-8 sm:py-12 w-full flex-1">
        <div className="bg-white rounded-3xl border border-[#134454]/15 shadow-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Info Panel */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#134454] to-[#1A5B6E] text-[#FAF5EC] p-7 sm:p-9 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F2B134] text-[#134454] text-[10px] font-extrabold uppercase tracking-wider">
                <span className="material-symbols-outlined text-[13px]">storefront</span>
                Merchant Central
              </span>
              <h1 className="font-heading font-extrabold text-2xl sm:text-3xl mt-4 leading-tight">
                Manage Storefronts & Live Inventory
              </h1>
              <p className="text-xs sm:text-sm text-[#FAF5EC]/80 mt-2 leading-relaxed">
                Sign in with your Supabase Merchant account to launch your storefront, publish products with full spec sheets, and adjust stock in real time.
              </p>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div className="flex items-start gap-2.5 bg-white/10 p-3 rounded-2xl border border-white/10">
                <span className="material-symbols-outlined text-[#8CD843] text-[18px]">bolt</span>
                <div>
                  <strong className="block">Instant Realtime Broadcast</strong>
                  <span className="text-[#FAF5EC]/75 text-[11px]">
                    Every +1 / -1 stock edit updates shopper screens live.
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 bg-white/10 p-3 rounded-2xl border border-white/10">
                <span className="material-symbols-outlined text-[#F2B134] text-[18px]">
                  fact_check
                </span>
                <div>
                  <strong className="block">Rich Specs & Materials</strong>
                  <span className="text-[#FAF5EC]/75 text-[11px]">
                    Attach materials, dimensions, wireless specs & custom JSON attributes.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Sign In / Sign Up Form */}
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
            <div className="flex gap-2 p-1 rounded-xl bg-[#F3F4F6] mb-6">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setAuthError('');
                }}
                className={`flex-1 py-2.5 rounded-lg text-xs font-extrabold transition-colors ${
                  authMode === 'signin'
                    ? 'bg-[#134454] text-[#FAF5EC] shadow-xs'
                    : 'text-[#1E2A2F]/70 hover:text-[#1E2A2F]'
                }`}
              >
                Merchant Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError('');
                }}
                className={`flex-1 py-2.5 rounded-lg text-xs font-extrabold transition-colors ${
                  authMode === 'signup'
                    ? 'bg-[#134454] text-[#FAF5EC] shadow-xs'
                    : 'text-[#1E2A2F]/70 hover:text-[#1E2A2F]'
                }`}
              >
                Create Merchant Account
              </button>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4 text-xs">
              {authMode === 'signup' && (
                <div>
                  <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                    Full Name / Business Contact
                  </label>
                  <input
                    type="text"
                    required
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    placeholder="e.g. Rohan Verma"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                  />
                </div>
              )}

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Merchant Email *
                </label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="merchant@store.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 rounded-xl bg-[#F2B134] hover:bg-[#e5a425] disabled:opacity-50 text-[#134454] font-extrabold text-sm shadow-sm transition-colors mt-1"
              >
                {busy
                  ? 'Authenticating...'
                  : authMode === 'signin'
                  ? 'Sign In to Merchant Portal →'
                  : 'Register Merchant Account →'}
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7 w-full flex-1 flex flex-col gap-5">
      {/* Top Merchant Header & Store Switcher */}
      <section className="bg-[#134454] text-[#FAF5EC] rounded-3xl p-5 sm:p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-[#F2B134] text-[#134454] text-[10px] font-extrabold uppercase tracking-wider">
              Merchant Portal
            </span>
            <span className="text-xs text-[#FAF5EC]/75 font-medium truncate">
              {user?.email}
            </span>
          </div>
          <h1 className="font-heading font-extrabold text-xl sm:text-2xl mt-1.5">
            {selectedStore ? selectedStore.store_name : 'Set Up Your Merchant Storefront'}
          </h1>
          {selectedStore?.slug && (
            <Link
              to={`/store/${selectedStore.slug}`}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#8CD843] hover:underline mt-1"
            >
              <span>View Public Storefront (/store/{selectedStore.slug})</span>
              <span className="material-symbols-outlined text-[14px]">open_in_new</span>
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {stores.length > 0 && (
            <select
              value={selectedStoreId}
              onChange={(e) => {
                setCreatingNewStore(false);
                setSelectedStoreId(e.target.value);
              }}
              aria-label="Select Store"
              className="px-3 py-2 rounded-xl bg-white/15 border border-white/20 text-xs font-bold text-white focus:outline-none"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id} className="text-[#1E2A2F]">
                  {s.store_name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              setCreatingNewStore(true);
              setActiveTab('store');
            }}
            className="px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-bold text-[#FAF5EC]"
          >
            + New Store
          </button>

          <button
            type="button"
            onClick={startNewProduct}
            className="px-4 py-2 rounded-xl bg-[#F2B134] hover:bg-[#e5a425] text-[#134454] text-xs font-extrabold flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">add_circle</span>
            <span>Add Product</span>
          </button>

          <button
            type="button"
            onClick={signOut}
            disabled={busy}
            className="px-3 py-2 rounded-xl bg-[#D9674A]/20 hover:bg-[#D9674A] text-[#FAF5EC] text-xs font-bold transition-colors"
          >
            Sign Out
          </button>
        </div>
      </section>

      {/* KPI Cards */}
      <StaggerItem slot="hero">
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-[#134454]/12 shadow-xs">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#134454]/70">
            Active SKUs
          </span>
          <p className="font-heading font-extrabold text-2xl text-[#1E2A2F] mt-1">
            {stats.skuCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-[#134454]/12 shadow-xs">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#067D62]">
            Total Units in Stock
          </span>
          <p className="font-heading font-extrabold text-2xl text-[#067D62] mt-1">
            {stats.totalUnits}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-[#134454]/12 shadow-xs">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">
            Low Stock Alerts
          </span>
          <p className="font-heading font-extrabold text-2xl text-amber-600 mt-1">
            {stats.lowStockCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-[#134454]/12 shadow-xs">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-700">
            Out of Stock
          </span>
          <p className="font-heading font-extrabold text-2xl text-red-600 mt-1">
            {stats.outOfStockCount}
          </p>
        </div>
      </section>
      </StaggerItem>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar bg-white p-1.5 rounded-2xl border border-[#134454]/12 shadow-xs">
        {[
          { id: 'inventory', label: 'Live Inventory Manager', icon: 'inventory_2' },
          {
            id: 'editor',
            label: productForm.id ? 'Edit Product & Specs' : 'Add Product & Specs',
            icon: 'add_box'
          },
          { id: 'store', label: 'Store Profile', icon: 'storefront' },
          { id: 'orders', label: `Orders & Pins (${merchantOrders.length})`, icon: 'pin_drop' },
          { id: 'logs', label: `Audit Logs (${logs.length})`, icon: 'history' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
              activeTab === tab.id
                ? 'bg-[#134454] text-[#FAF5EC]'
                : 'text-[#1E2A2F]/70 hover:bg-[#F3F4F6]'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE INVENTORY MANAGER */}
      {activeTab === 'inventory' && (
        <section className="bg-white rounded-3xl border border-[#134454]/12 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#134454]/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading font-extrabold text-base sm:text-lg text-[#1E2A2F]">
                Live Inventory Manager
              </h2>
              <p className="text-xs text-[#1E2A2F]/60">
                Use -1 / +1 or Set Stock to broadcast updates immediately via Supabase Realtime
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inventorySearch}
                onChange={(e) => setInventorySearch(e.target.value)}
                placeholder="Filter SKUs..."
                className="px-3 py-2 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
              />
              <button
                type="button"
                onClick={() => refresh()}
                className="p-2 rounded-xl bg-[#FAF5EC] border border-[#134454]/15 text-[#134454]"
                title="Refresh Inventory"
              >
                <span className="material-symbols-outlined text-[18px]">refresh</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs font-bold text-[#134454]">
              Loading merchant inventory...
            </div>
          ) : storeProducts.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-4xl text-[#134454]/35">
                inventory_2
              </span>
              <p className="text-sm font-bold text-[#1E2A2F]">No Products in This Store Yet</p>
              <button
                type="button"
                onClick={startNewProduct}
                className="px-5 py-2.5 rounded-xl bg-[#F2B134] text-[#134454] text-xs font-extrabold"
              >
                + Add Your First Product & Specs
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F4F6] text-[10px] font-extrabold uppercase tracking-wider text-[#134454]">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-3">Price</th>
                    <th className="py-3 px-3">Live Stock Status</th>
                    <th className="py-3 px-3">Instant Stock Control</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#134454]/10">
                  {storeProducts.map((p) => {
                    const status = formatStockStatus(p.stock_quantity, p.low_stock_threshold);
                    const thumb =
                      (Array.isArray(p.images) && p.images[0]) ||
                      '/assets/rentables-logo.png';

                    return (
                      <tr key={p.id} className="hover:bg-[#FAF5EC]/50">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-[210px]">
                            <img
                              src={thumb}
                              alt={p.title}
                              className="w-12 h-12 rounded-xl object-cover bg-[#F3F4F6] border border-[#134454]/10 shrink-0"
                            />
                            <div className="min-w-0">
                              <Link
                                to={`/item/${p.slug || p.id}`}
                                className="font-bold text-sm text-[#1E2A2F] hover:text-[#134454] block truncate max-w-[230px]"
                              >
                                {p.title}
                              </Link>
                              <span className="text-[11px] text-[#1E2A2F]/60">
                                {p.category} • {p.brand}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="font-extrabold text-sm text-[#1E2A2F] block">
                            ₹{Number(p.discount_price || p.price || 0).toLocaleString('en-IN')}
                          </span>
                          {p.discount_price && Number(p.discount_price) < Number(p.price) && (
                            <span className="text-[10px] text-[#1E2A2F]/50 line-through">
                              ₹{Number(p.price).toLocaleString('en-IN')}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold ${status.badgeClass}`}
                          >
                            {status.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={busy || Number(p.stock_quantity) <= 0}
                              onClick={() => handleQuickStockAdjust(p, -1)}
                              className="w-8 h-8 rounded-lg bg-[#F3F4F6] hover:bg-[#D9674A] hover:text-white disabled:opacity-35 font-extrabold text-xs flex items-center justify-center border border-[#134454]/15"
                              title="Decrease stock by 1"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleQuickStockAdjust(p, 1)}
                              className="w-8 h-8 rounded-lg bg-[#F3F4F6] hover:bg-[#067D62] hover:text-white disabled:opacity-35 font-extrabold text-xs flex items-center justify-center border border-[#134454]/15"
                              title="Increase stock by 1"
                            >
                              +1
                            </button>

                            <div className="flex items-center gap-1 ml-1">
                              <input
                                type="number"
                                min="0"
                                value={customStockInputs[p.id] ?? String(p.stock_quantity ?? 0)}
                                onChange={(e) =>
                                  setCustomStockInputs((prev) => ({
                                    ...prev,
                                    [p.id]: e.target.value
                                  }))
                                }
                                aria-label={`Stock quantity for ${p.title}`}
                                className="w-16 px-2 py-1.5 rounded-lg bg-[#F3F4F6] border border-[#134454]/20 text-xs font-bold text-center"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSetCustomStock(p)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#134454] hover:bg-[#0f3845] text-[#FAF5EC] text-[11px] font-bold"
                              >
                                Set
                              </button>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditProduct(p)}
                              className="px-3 py-1.5 rounded-lg bg-[#FAF5EC] border border-[#134454]/20 text-[#134454] font-bold hover:bg-[#134454] hover:text-white transition-colors"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteProduct(p)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-bold hover:bg-red-600 hover:text-white transition-colors"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: PRODUCT + SPECS CREATOR / EDITOR */}
      {activeTab === 'editor' && (
        <section className="bg-white rounded-3xl border border-[#134454]/12 p-5 sm:p-7 shadow-xs">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#134454]/10 mb-5">
            <div>
              <h2 className="font-heading font-extrabold text-lg text-[#1E2A2F]">
                {productForm.id ? 'Edit Product & Specifications' : 'Add New Product & Specifications'}
              </h2>
              <p className="text-xs text-[#1E2A2F]/60">
                Publish live stock alongside structured materials, connectivity, warranty & custom JSON specs
              </p>
            </div>
            {productForm.id && (
              <button
                type="button"
                onClick={startNewProduct}
                className="px-3.5 py-2 rounded-xl bg-[#F3F4F6] text-xs font-bold text-[#1E2A2F]"
              >
                Switch to New Product
              </button>
            )}
          </div>

          <form onSubmit={handleSaveProduct} className="flex flex-col gap-6 text-xs">
            {/* Core Product Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Product Title *
                </label>
                <input
                  type="text"
                  required
                  value={productForm.title}
                  onChange={(e) => setProductForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Sony Alpha A7 IV Mirrorless Body"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  URL Slug (optional)
                </label>
                <input
                  type="text"
                  value={productForm.slug}
                  onChange={(e) => setProductForm((f) => ({ ...f, slug: e.target.value }))}
                  placeholder="auto-generated if blank"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Category *
                </label>
                <select
                  value={productForm.category}
                  onChange={(e) => setProductForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm font-semibold focus:outline-none"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Brand *
                </label>
                <input
                  type="text"
                  required
                  value={productForm.brand}
                  onChange={(e) => setProductForm((f) => ({ ...f, brand: e.target.value }))}
                  placeholder="e.g. Sony, Bose, DeWalt"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  MRP Price (₹) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={productForm.price}
                  onChange={(e) => setProductForm((f) => ({ ...f, price: e.target.value }))}
                  placeholder="24999"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Offer / Discount Price (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={productForm.discount_price}
                  onChange={(e) =>
                    setProductForm((f) => ({ ...f, discount_price: e.target.value }))
                  }
                  placeholder="Optional deal price"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Stock Quantity *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={productForm.stock_quantity}
                  onChange={(e) =>
                    setProductForm((f) => ({ ...f, stock_quantity: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Low Stock Threshold
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={productForm.low_stock_threshold}
                  onChange={(e) =>
                    setProductForm((f) => ({ ...f, low_stock_threshold: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Product Description
                </label>
                <textarea
                  rows={3}
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Key highlights, included accessories, build quality..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>

              <div>
                <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                  Product Image URLs (one per line or comma-separated)
                </label>
                <textarea
                  rows={3}
                  value={productForm.imagesText}
                  onChange={(e) =>
                    setProductForm((f) => ({ ...f, imagesText: e.target.value }))
                  }
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
                />
              </div>
            </div>

            {/* Detailed Specifications & Materials (`product_specs`) */}
            <div className="p-5 rounded-2xl bg-[#FAF5EC] border border-[#134454]/15 flex flex-col gap-4">
              <div>
                <h3 className="font-heading font-extrabold text-sm text-[#134454]">
                  Detailed Specifications & Materials (`product_specs`)
                </h3>
                <p className="text-[11px] text-[#1E2A2F]/65">
                  Shown in the structured spec table on the consumer Product Detail Page
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                    Material
                  </label>
                  <input
                    type="text"
                    value={productForm.material}
                    onChange={(e) =>
                      setProductForm((f) => ({ ...f, material: e.target.value }))
                    }
                    placeholder="e.g. Magnesium Alloy & Polycarbonate"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
                  />
                </div>

                <div>
                  <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                    Dimensions
                  </label>
                  <input
                    type="text"
                    value={productForm.dimensions}
                    onChange={(e) =>
                      setProductForm((f) => ({ ...f, dimensions: e.target.value }))
                    }
                    placeholder="e.g. 131.3 x 96.4 x 79.8 mm"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
                  />
                </div>

                <div>
                  <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                    Weight
                  </label>
                  <input
                    type="text"
                    value={productForm.weight}
                    onChange={(e) =>
                      setProductForm((f) => ({ ...f, weight: e.target.value }))
                    }
                    placeholder="e.g. 658 g"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                    Connectivity / Wireless Specs
                  </label>
                  <input
                    type="text"
                    value={productForm.connectivity_or_wireless_specs}
                    onChange={(e) =>
                      setProductForm((f) => ({
                        ...f,
                        connectivity_or_wireless_specs: e.target.value
                      }))
                    }
                    placeholder="e.g. Bluetooth 5.3, Dual-Band Wi-Fi 6, USB-C PD"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
                  />
                </div>

                <div>
                  <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                    Warranty
                  </label>
                  <input
                    type="text"
                    value={productForm.warranty}
                    onChange={(e) =>
                      setProductForm((f) => ({ ...f, warranty: e.target.value }))
                    }
                    placeholder="e.g. 2 Years Manufacturer Warranty"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#134454]/15 text-xs focus:outline-none focus:border-[#134454]"
                  />
                </div>
              </div>

              {/* Dynamic Custom Attributes JSONB Builder */}
              <div className="pt-2 border-t border-[#134454]/10">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-extrabold uppercase tracking-wider text-[10px] text-[#134454]">
                    Custom Technical Attributes (JSONB)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomAttrs((prev) => [...prev, { key: '', value: '' }])
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#134454] text-[#FAF5EC] text-[10px] font-extrabold"
                  >
                    + Add Attribute
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {customAttrs.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={row.key}
                        onChange={(e) =>
                          setCustomAttrs((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, key: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Attribute (e.g. Battery Life)"
                        className="col-span-5 px-3 py-2 rounded-xl bg-white border border-[#134454]/15 text-xs"
                      />
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) =>
                          setCustomAttrs((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, value: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Value (e.g. 30 Hours)"
                        className="col-span-6 px-3 py-2 rounded-xl bg-white border border-[#134454]/15 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCustomAttrs((prev) =>
                            prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ key: '', value: '' }]
                          )
                        }
                        className="col-span-1 h-8 rounded-lg bg-white border border-[#134454]/15 text-[#D9674A] flex items-center justify-center"
                        title="Remove attribute"
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 flex-wrap">
              <label className="inline-flex items-center gap-2 font-bold text-xs text-[#134454] cursor-pointer">
                <input
                  type="checkbox"
                  checked={productForm.is_active}
                  onChange={(e) =>
                    setProductForm((f) => ({ ...f, is_active: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#067D62]"
                />
                <span>Publish Active on Storefront Immediately</span>
              </label>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('inventory')}
                  className="px-5 py-3 rounded-xl bg-[#F3F4F6] text-[#1E2A2F] font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-3 rounded-xl bg-[#134454] hover:bg-[#0f3845] disabled:opacity-50 text-[#FAF5EC] font-extrabold text-xs shadow-sm"
                >
                  {busy
                    ? 'Saving to Supabase...'
                    : productForm.id
                    ? 'Update Product & Specs →'
                    : 'Publish Product & Specs →'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: STORE PROFILE SETUP / EDITOR */}
      {activeTab === 'store' && (
        <section className="bg-white rounded-3xl border border-[#134454]/12 p-5 sm:p-7 shadow-xs max-w-2xl">
          <h2 className="font-heading font-extrabold text-lg text-[#1E2A2F]">
            {creatingNewStore || !storeForm.id
              ? 'Create Verified Merchant Storefront'
              : 'Edit Storefront Profile'}
          </h2>
          <p className="text-xs text-[#1E2A2F]/60 mt-0.5 mb-5">
            Your storefront gets its own shareable URL at /store/your-slug
          </p>

          <form onSubmit={handleSaveStore} className="flex flex-col gap-4 text-xs">
            <div>
              <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                Store Name *
              </label>
              <input
                type="text"
                required
                value={storeForm.store_name}
                onChange={(e) => setStoreForm((f) => ({ ...f, store_name: e.target.value }))}
                placeholder="e.g. Apex Camera & Studio Hub"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
              />
            </div>

            <div>
              <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                Store Slug (optional)
              </label>
              <input
                type="text"
                value={storeForm.slug}
                onChange={(e) => setStoreForm((f) => ({ ...f, slug: e.target.value }))}
                placeholder="e.g. apex-camera-hub"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
              />
            </div>

            <div>
              <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                Store Logo URL
              </label>
              <input
                type="url"
                value={storeForm.logo_url}
                onChange={(e) => setStoreForm((f) => ({ ...f, logo_url: e.target.value }))}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
              />
            </div>

            <div>
              <label className="block font-extrabold uppercase tracking-wider text-[10px] text-[#134454] mb-1">
                Store Description
              </label>
              <textarea
                rows={3}
                value={storeForm.description}
                onChange={(e) => setStoreForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Authorized seller of studio cameras, wireless audio & rugged field gear..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F3F4F6] border border-[#134454]/15 text-sm focus:outline-none focus:border-[#134454]"
              />
            </div>

            <div className="flex gap-3 pt-2">
              {stores.length > 0 && creatingNewStore && (
                <button
                  type="button"
                  onClick={() => setCreatingNewStore(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F3F4F6] text-[#1E2A2F] font-bold"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-3 rounded-xl bg-[#F2B134] hover:bg-[#e5a425] disabled:opacity-50 text-[#134454] font-extrabold text-xs shadow-xs"
              >
                {busy ? 'Saving Storefront...' : 'Save Storefront Profile →'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 4: INCOMING ORDERS & DELIVERY PINS */}
      {activeTab === 'orders' && (
        <section className="bg-white rounded-3xl border border-[#134454]/12 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-heading font-extrabold text-base sm:text-lg text-[#1E2A2F]">
                Customer Orders &amp; Delivery Map Pins
              </h2>
              <p className="text-xs text-[#1E2A2F]/60">
                Open verified customer delivery pins directly in Google Maps for courier dispatch
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOrders(stores.map((s) => s.id))}
              className="px-3 py-1.5 rounded-xl bg-[#FAF5EC] border border-[#134454]/15 text-xs font-bold text-[#134454]"
            >
              {loadingOrders ? 'Refreshing...' : 'Refresh Orders'}
            </button>
          </div>

          {merchantOrders.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#F3F4F6] text-center text-xs text-[#1E2A2F]/65">
              No customer delivery orders placed yet.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {merchantOrders.map((ord) => {
                const addr = ord.delivery_address || {};
                const lat = ord.delivery_latitude ?? addr.latitude;
                const lng = ord.delivery_longitude ?? addr.longitude;
                const mapsHref =
                  ord.delivery_maps_url ||
                  (lat != null && lng != null ? buildGoogleMapsUrl(lat, lng) : '');
                return (
                  <div
                    key={ord.id}
                    className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-heading font-extrabold text-sm text-[#134252]">
                          {ord.customer_name || ord.customer_email || 'Customer'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#EAF6EE] text-[#067D62] text-[10px] font-extrabold">
                          {ord.status}
                        </span>
                        <span className="font-bold text-[#134252]">
                          ₹{Number(ord.total_amount || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-1">
                        <strong>{addr.label || 'Delivery'}:</strong>{' '}
                        {addr.flat_details ? `${addr.flat_details}, ` : ''}
                        {addr.formatted_address || `${addr.area || ''} ${addr.city || ''}`}
                        {addr.pincode ? ` (PIN ${addr.pincode})` : ''}
                      </p>
                      {addr.delivery_note && (
                        <p className="text-[11px] text-[#28B49E] font-semibold mt-0.5">
                          Note: {addr.delivery_note}
                        </p>
                      )}
                    </div>
                    {mapsHref && (
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF5EC] border border-[#28B49E]/40 text-[#134252] font-extrabold text-[11px] shrink-0 text-center"
                      >
                        Open Delivery Pin in Google Maps ↗
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: LIVE AUDIT LOGS */}
      {activeTab === 'logs' && (
        <section className="bg-white rounded-3xl border border-[#134454]/12 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-heading font-extrabold text-base sm:text-lg text-[#1E2A2F]">
                Inventory Movement Audit Logs
              </h2>
              <p className="text-xs text-[#1E2A2F]/60">
                Every consumer purchase and merchant stock adjustment across your stores
              </p>
            </div>
            <button
              type="button"
              onClick={() => refresh()}
              className="px-3 py-1.5 rounded-xl bg-[#FAF5EC] border border-[#134454]/15 text-xs font-bold text-[#134454]"
            >
              Refresh Logs
            </button>
          </div>

          {logs.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#F3F4F6] text-center text-xs text-[#1E2A2F]/65">
              No inventory logs recorded yet.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {logs.map((log) => {
                const delta = Number(log.change_amount ?? 0);
                const prod = products.find((p) => p.id === log.product_id);
                return (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-2xl bg-[#F3F4F6] border border-[#134454]/10 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-[#1E2A2F] block truncate">
                        {prod?.title || `Product ${log.product_id}`}
                      </span>
                      <span className="text-[11px] text-[#1E2A2F]/65">
                        {log.reason || 'Stock change'} • {log.previous_stock} → {log.new_stock} units
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-lg font-extrabold ${
                          delta >= 0
                            ? 'bg-[#067D62]/15 text-[#067D62]'
                            : 'bg-[#D9674A]/15 text-[#D9674A]'
                        }`}
                      >
                        {delta >= 0 ? `+${delta}` : delta}
                      </span>
                      <span className="block text-[10px] text-[#1E2A2F]/50 mt-0.5">
                        {log.created_at
                          ? new Date(log.created_at).toLocaleString('en-IN')
                          : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
