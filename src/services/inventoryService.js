import { supabase } from '../lib/supabaseClient';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toError(err, fallbackMessage) {
  if (!err) return new Error(fallbackMessage);
  if (err instanceof Error) return err;
  const message = err.message || err.error_description || err.details || fallbackMessage;
  const error = new Error(message);
  if (err.code) error.code = err.code;
  return error;
}

function slugify(value, fallback = 'item') {
  const base = String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || fallback;
}

function normalizeSpecs(rawSpecs) {
  const spec = Array.isArray(rawSpecs) ? rawSpecs[0] || null : rawSpecs || null;
  if (!spec) return null;
  return {
    ...spec,
    custom_attributes:
      spec.custom_attributes && typeof spec.custom_attributes === 'object'
        ? spec.custom_attributes
        : {}
  };
}

/**
 * Normalizes a joined product row from Supabase so consumers can reliably read
 * `product.store`, `product.specs`, `product.images`, and `product.stockStatus`.
 */
export function normalizeProduct(row) {
  if (!row) return null;
  const specs = normalizeSpecs(row.product_specs ?? row.specs);
  const store = Array.isArray(row.stores) ? row.stores[0] || null : row.stores || row.store || null;
  const stockQuantity = Number.isFinite(Number(row.stock_quantity)) ? Number(row.stock_quantity) : 0;
  const lowStockThreshold = Number.isFinite(Number(row.low_stock_threshold))
    ? Number(row.low_stock_threshold)
    : 5;

  return {
    ...row,
    price: Number(row.price) || 0,
    discount_price: row.discount_price != null ? Number(row.discount_price) : null,
    stock_quantity: stockQuantity,
    low_stock_threshold: lowStockThreshold,
    images: Array.isArray(row.images) ? row.images : [],
    stores: store,
    store,
    product_specs: specs,
    specs,
    stockStatus: formatStockStatus(stockQuantity, lowStockThreshold)
  };
}

/**
 * Formats a product's stock level into a UI-ready status descriptor.
 *
 * @param {number} stockQuantity
 * @param {number} [lowStockThreshold=5]
 * @returns {{ label: string, tone: 'out'|'low'|'in', badgeClass: string, inStock: boolean, isLow: boolean }}
 */
export function formatStockStatus(stockQuantity, lowStockThreshold = 5) {
  const qty = Math.max(
    0,
    Number.isFinite(Number(stockQuantity)) ? Math.floor(Number(stockQuantity)) : 0
  );
  const threshold = Math.max(
    1,
    Number.isFinite(Number(lowStockThreshold)) ? Math.floor(Number(lowStockThreshold)) : 5
  );

  if (qty <= 0) {
    return {
      label: 'Out of Stock',
      tone: 'out',
      badgeClass: 'bg-[#FDECEC] text-[#B42318] border border-[#F9C6C2]',
      inStock: false,
      isLow: false
    };
  }

  if (qty <= threshold) {
    return {
      label: `Only ${qty} left in stock — order soon`,
      tone: 'low',
      badgeClass: 'bg-[#FFF5E1] text-[#9A5B00] border border-[#F5D08A]',
      inStock: true,
      isLow: true
    };
  }

  return {
    label: `In Stock — ${qty} units left`,
    tone: 'in',
    badgeClass: 'bg-[#EAF6EE] text-[#146C3B] border border-[#B7E1C7]',
    inStock: true,
    isLow: false
  };
}

const SEEDED_DEMO_PRODUCT_IDS = new Set([
  'fdbce881-6fdc-443e-883c-f0861fb58e0e',
  'b0109db7-8a46-4497-9a5f-b256108144a7',
  'ad14510e-4c7f-4345-bca3-0b49cff4fcee',
  '1b92a8e9-3d97-43a4-b723-0ea67dd072f1',
  '9efbe31e-1b86-47e8-8661-c3a0978de264',
  '59254d1f-a881-4fe9-a9c5-68e900e535f4',
  'a631870c-4ee2-4a8c-a122-4ff36c6cdf46',
  '87eaffca-1717-4ad9-be9a-283ab0b462bc',
  'da015c92-aaec-4eff-9204-0dda59986a21'
]);

/**
 * Lists all verified active storefronts ordered alphabetically.
 */
export async function fetchActiveStores() {
  const { data, error } = await supabase
    .from('stores')
    .select(
      'id, owner_id, store_name, slug, logo_url, description, verified, area, city, latitude, longitude, created_at'
    )
    .eq('verified', true)
    .order('store_name', { ascending: true });

  if (error) {
    throw toError(error, 'Failed to load active stores.');
  }

  return data || [];
}

/**
 * Fetches a verified storefront by slug together with its active products and specs.
 *
 * @param {string} slug
 * @returns {Promise<{ store: object, products: Array<object> }>}
 */
export async function fetchStoreBySlug(slug) {
  if (!slug || !String(slug).trim()) {
    throw new Error('Store slug is required.');
  }

  const cleanSlug = String(slug).trim();
  const { data: store, error: storeError } = await supabase
    .from('stores')
    .select('*')
    .eq('slug', cleanSlug)
    .maybeSingle();

  if (storeError) {
    throw toError(storeError, `Failed to load store "${cleanSlug}".`);
  }
  if (!store) {
    throw new Error(`Store "${cleanSlug}" was not found.`);
  }

  const { data: products, error: productsError } = await supabase
    .from('products')
    .select(
      '*, stores(id, store_name, slug, logo_url, verified, area, city, latitude, longitude), product_specs(*)'
    )
    .eq('store_id', store.id)
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (productsError) {
    throw toError(productsError, `Failed to load products for store "${store.store_name}".`);
  }

  return {
    store,
    products: (products || [])
      .filter((p) => !SEEDED_DEMO_PRODUCT_IDS.has(p.id))
      .map(normalizeProduct)
  };
}

/**
 * Queries live active products joined with storefront and technical spec metadata.
 *
 * @param {object} [filters]
 * @param {string} [filters.category]
 * @param {string} [filters.search]
 * @param {string} [filters.storeId]
 * @param {boolean} [filters.inStockOnly]
 * @param {string} [filters.sort] - 'newest' | 'price_asc' | 'price_desc' | 'stock_desc' | 'stock_asc'
 * @returns {Promise<Array<object>>}
 */
export async function fetchLiveProducts({
  category,
  search,
  storeId,
  inStockOnly = false,
  sort = 'newest'
} = {}) {
  let query = supabase
    .from('products')
    .select(
      '*, stores(id, store_name, slug, logo_url, verified, area, city, latitude, longitude), product_specs(*)'
    )
    .eq('is_active', true);

  if (category && category !== 'all') {
    query = query.ilike('category', String(category).trim());
  }

  if (storeId) {
    query = query.eq('store_id', storeId);
  }

  if (inStockOnly) {
    query = query.gt('stock_quantity', 0);
  }

  const searchTerm = typeof search === 'string' ? search.trim() : '';
  if (searchTerm) {
    const safePattern = searchTerm.replace(/[%_,()]/g, ' ').trim();
    if (safePattern) {
      query = query.or(
        `title.ilike.%${safePattern}%,description.ilike.%${safePattern}%,brand.ilike.%${safePattern}%,category.ilike.%${safePattern}%`
      );
    }
  }

  switch (sort) {
    case 'price_asc':
      query = query.order('price', { ascending: true });
      break;
    case 'price_desc':
      query = query.order('price', { ascending: false });
      break;
    case 'stock_desc':
      query = query.order('stock_quantity', { ascending: false });
      break;
    case 'stock_asc':
      query = query.order('stock_quantity', { ascending: true });
      break;
    case 'newest':
    default:
      query = query.order('created_at', { ascending: false });
      break;
  }

  const { data, error } = await query;
  if (error) {
    throw toError(error, 'Failed to fetch live inventory products.');
  }

  return (data || [])
    .filter((p) => !SEEDED_DEMO_PRODUCT_IDS.has(p.id))
    .map(normalizeProduct);
}

/**
 * Fetches a single active product by UUID or slug along with its store, specs, and recent inventory logs.
 *
 * @param {string} slugOrId
 * @returns {Promise<{ product: object, specs: object|null, store: object|null, logs: Array<object> }>}
 */
export async function fetchProductDetail(slugOrId) {
  if (!slugOrId || !String(slugOrId).trim()) {
    throw new Error('Product slug or ID is required.');
  }

  const identifier = String(slugOrId).trim();
  const isUuid = UUID_REGEX.test(identifier);

  const { data, error } = await supabase
    .from('products')
    .select('*, stores(*), product_specs(*)')
    .eq('is_active', true)
    .eq(isUuid ? 'id' : 'slug', identifier)
    .maybeSingle();

  if (error) {
    throw toError(error, `Failed to load product "${identifier}".`);
  }
  if (!data) {
    throw new Error(`Product "${identifier}" was not found or is no longer active.`);
  }

  const normalized = normalizeProduct(data);

  const { data: logs, error: logsError } = await supabase
    .from('inventory_logs')
    .select('*')
    .eq('product_id', normalized.id)
    .order('created_at', { ascending: false })
    .limit(20);

  if (logsError) {
    throw toError(logsError, 'Failed to load product inventory logs.');
  }

  return {
    product: normalized,
    specs: normalized.specs,
    store: normalized.store,
    logs: logs || []
  };
}

/**
 * Atomically decrements a product's stock via the `decrement_product_stock` RPC
 * and logs the purchase event in `inventory_logs`.
 *
 * @param {string} productId
 * @param {number} [qty=1]
 * @returns {Promise<{ productId: string, qty: number, stockQuantity: number }>}
 */
export async function purchaseProductStock(productId, qty = 1) {
  if (!productId) {
    throw new Error('Product ID is required to purchase stock.');
  }
  const parsedQty = Number(qty);
  if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
    throw new Error('Purchase quantity must be a positive integer.');
  }

  const { data, error } = await supabase.rpc('decrement_product_stock', {
    p_product_id: productId,
    p_qty: parsedQty,
    p_reason: 'Consumer Purchase'
  });

  if (error) {
    throw toError(error, 'Failed to complete stock purchase.');
  }

  const nextStock =
    typeof data === 'number'
      ? data
      : Number(data?.stock_quantity ?? data?.[0]?.stock_quantity ?? data);

  return {
    productId,
    qty: parsedQty,
    stockQuantity: Number.isFinite(nextStock) ? nextStock : 0
  };
}

/**
 * Registers a new merchant account with Supabase Auth.
 */
export async function merchantSignUp({ email, password, fullName }) {
  if (!email || !password) {
    throw new Error('Email and password are required to create a merchant account.');
  }

  const { data, error } = await supabase.auth.signUp({
    email: String(email).trim(),
    password: String(password),
    options: {
      data: {
        full_name: fullName ? String(fullName).trim() : '',
        role: 'merchant'
      }
    }
  });

  if (error) {
    throw toError(error, 'Merchant sign-up failed.');
  }

  return {
    user: data?.user || null,
    session: data?.session || null
  };
}

/**
 * Signs in an existing merchant account with email and password.
 */
export async function merchantSignIn({ email, password }) {
  if (!email || !password) {
    throw new Error('Email and password are required to sign in.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email).trim(),
    password: String(password)
  });

  if (error) {
    throw toError(error, 'Merchant sign-in failed.');
  }

  return {
    user: data?.user || null,
    session: data?.session || null
  };
}

/**
 * Signs out the current merchant session.
 */
export async function merchantSignOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw toError(error, 'Failed to sign out.');
  }
}

/**
 * Reads the persisted Supabase Auth session and user if present.
 */
export async function getMerchantSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw toError(error, 'Failed to inspect merchant auth session.');
  }
  return {
    session: data?.session || null,
    user: data?.session?.user || null
  };
}

/**
 * Loads all stores owned by `ownerId`, all their active and inactive products with specs,
 * and recent inventory logs across those stores.
 */
export async function fetchMerchantStoresAndProducts(ownerId) {
  if (!ownerId) {
    throw new Error('Merchant owner ID is required.');
  }

  const { data: stores, error: storesError } = await supabase
    .from('stores')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });

  if (storesError) {
    throw toError(storesError, 'Failed to load merchant storefronts.');
  }

  const ownedStores = stores || [];
  if (ownedStores.length === 0) {
    return { stores: [], products: [], logs: [] };
  }

  const storeIds = ownedStores.map((s) => s.id);

  const [productsRes, logsRes] = await Promise.all([
    supabase
      .from('products')
      .select('*, stores(id, store_name, slug, logo_url, verified), product_specs(*)')
      .in('store_id', storeIds)
      .order('created_at', { ascending: false }),
    supabase
      .from('inventory_logs')
      .select('*')
      .in('store_id', storeIds)
      .order('created_at', { ascending: false })
      .limit(50)
  ]);

  if (productsRes.error) {
    throw toError(productsRes.error, 'Failed to load merchant products.');
  }
  if (logsRes.error) {
    throw toError(logsRes.error, 'Failed to load merchant inventory logs.');
  }

  return {
    stores: ownedStores,
    products: (productsRes.data || []).map(normalizeProduct),
    logs: logsRes.data || []
  };
}

/**
 * Creates or updates a merchant storefront owned by `ownerId`.
 */
export async function upsertMerchantStore(ownerId, storePayload) {
  if (!ownerId) {
    throw new Error('Merchant owner ID is required to save a storefront.');
  }
  const storeName = String(storePayload?.store_name || '').trim();
  if (!storeName) {
    throw new Error('Store name is required.');
  }

  const baseSlug = slugify(storePayload?.slug || storeName, 'store');
  const slug = storePayload?.id
    ? baseSlug
    : `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

  const payload = {
    owner_id: ownerId,
    store_name: storeName,
    slug: storePayload?.slug ? slugify(storePayload.slug, 'store') : slug,
    logo_url: storePayload?.logo_url ? String(storePayload.logo_url).trim() : null,
    description: storePayload?.description ? String(storePayload.description).trim() : null,
    verified: storePayload?.verified !== undefined ? Boolean(storePayload.verified) : true
  };

  if (storePayload?.id) {
    const { data, error } = await supabase
      .from('stores')
      .update(payload)
      .eq('id', storePayload.id)
      .eq('owner_id', ownerId)
      .select('*')
      .single();

    if (error) {
      throw toError(error, 'Failed to update storefront.');
    }
    return data;
  }

  const { data, error } = await supabase
    .from('stores')
    .insert(payload)
    .select('*')
    .single();

  if (error) {
    throw toError(error, 'Failed to create storefront.');
  }
  return data;
}

/**
 * Inserts or updates a product in `products` and its technical specifications in `product_specs`.
 */
export async function upsertMerchantProductWithSpecs(storeId, productPayload, specsPayload = {}) {
  if (!storeId) {
    throw new Error('Store ID is required to save a product.');
  }
  const title = String(productPayload?.title || '').trim();
  if (!title) {
    throw new Error('Product title is required.');
  }

  const price = Number(productPayload?.price);
  if (!Number.isFinite(price) || price < 0) {
    throw new Error('Product price must be a non-negative number.');
  }

  const stockQuantity =
    productPayload?.stock_quantity !== undefined
      ? Math.max(0, Math.floor(Number(productPayload.stock_quantity) || 0))
      : 0;
  const lowStockThreshold =
    productPayload?.low_stock_threshold !== undefined
      ? Math.max(1, Math.floor(Number(productPayload.low_stock_threshold) || 5))
      : 5;

  const isUpdate = Boolean(productPayload?.id);
  const generatedSlug = isUpdate
    ? slugify(productPayload.slug || title, 'product')
    : `${slugify(productPayload.slug || title, 'product')}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

  const productData = {
    store_id: storeId,
    title,
    slug: productPayload?.slug ? slugify(productPayload.slug, 'product') : generatedSlug,
    description: productPayload?.description ? String(productPayload.description).trim() : null,
    price,
    discount_price:
      productPayload?.discount_price !== undefined &&
      productPayload?.discount_price !== '' &&
      productPayload?.discount_price !== null
        ? Number(productPayload.discount_price)
        : null,
    category: String(productPayload?.category || 'General').trim(),
    brand: String(productPayload?.brand || 'Generic').trim(),
    stock_quantity: stockQuantity,
    low_stock_threshold: lowStockThreshold,
    is_active: productPayload?.is_active !== undefined ? Boolean(productPayload.is_active) : true,
    images: Array.isArray(productPayload?.images)
      ? productPayload.images.filter(Boolean)
      : productPayload?.image_url
        ? [String(productPayload.image_url).trim()]
        : [],
    updated_at: new Date().toISOString()
  };

  let savedProduct;
  if (isUpdate) {
    const { data, error } = await supabase
      .from('products')
      .update(productData)
      .eq('id', productPayload.id)
      .eq('store_id', storeId)
      .select('*')
      .single();

    if (error) {
      throw toError(error, 'Failed to update product.');
    }
    savedProduct = data;
  } else {
    const { data, error } = await supabase
      .from('products')
      .insert(productData)
      .select('*')
      .single();

    if (error) {
      throw toError(error, 'Failed to create product.');
    }
    savedProduct = data;
  }

  const customAttrs =
    specsPayload?.custom_attributes && typeof specsPayload.custom_attributes === 'object'
      ? specsPayload.custom_attributes
      : {};

  const specsRecord = {
    product_id: savedProduct.id,
    material: specsPayload?.material ? String(specsPayload.material).trim() : null,
    dimensions: specsPayload?.dimensions ? String(specsPayload.dimensions).trim() : null,
    weight: specsPayload?.weight ? String(specsPayload.weight).trim() : null,
    connectivity_or_wireless_specs: specsPayload?.connectivity_or_wireless_specs
      ? String(specsPayload.connectivity_or_wireless_specs).trim()
      : null,
    warranty: specsPayload?.warranty ? String(specsPayload.warranty).trim() : null,
    custom_attributes: customAttrs
  };

  const { data: savedSpecs, error: specsError } = await supabase
    .from('product_specs')
    .upsert(specsRecord, { onConflict: 'product_id' })
    .select('*')
    .single();

  if (specsError) {
    throw toError(specsError, 'Product saved, but failed to save product specifications.');
  }

  const { data: hydrated, error: fetchError } = await supabase
    .from('products')
    .select('*, stores(id, store_name, slug, logo_url, verified), product_specs(*)')
    .eq('id', savedProduct.id)
    .single();

  if (fetchError || !hydrated) {
    return normalizeProduct({ ...savedProduct, product_specs: savedSpecs });
  }

  return normalizeProduct(hydrated);
}

/**
 * Deletes a merchant product by ID (cascading to `product_specs` and `inventory_logs`).
 */
export async function deleteMerchantProduct(productId, storeId) {
  if (!productId) {
    throw new Error('Product ID is required to delete a product.');
  }

  let query = supabase.from('products').delete().eq('id', productId);
  if (storeId) {
    query = query.eq('store_id', storeId);
  }

  const { error } = await query;
  if (error) {
    throw toError(error, 'Failed to delete product.');
  }
}

/**
 * Updates a product's `stock_quantity` and records an audit entry in `inventory_logs`.
 */
export async function updateProductStock({
  productId,
  storeId,
  newStock,
  previousStock,
  reason = 'Merchant Stock Adjustment',
  actorId = null
}) {
  if (!productId) {
    throw new Error('Product ID is required to update stock.');
  }

  const parsedNew = Math.floor(Number(newStock));
  if (!Number.isFinite(parsedNew) || parsedNew < 0) {
    throw new Error('New stock quantity must be a non-negative integer.');
  }

  const parsedPrev = Number.isFinite(Number(previousStock))
    ? Math.floor(Number(previousStock))
    : parsedNew;

  let updateQuery = supabase
    .from('products')
    .update({
      stock_quantity: parsedNew,
      updated_at: new Date().toISOString()
    })
    .eq('id', productId);

  if (storeId) {
    updateQuery = updateQuery.eq('store_id', storeId);
  }

  const { data: updatedProduct, error: updateError } = await updateQuery
    .select('*, stores(id, store_name, slug, logo_url, verified), product_specs(*)')
    .single();

  if (updateError) {
    throw toError(updateError, 'Failed to update product stock.');
  }

  const resolvedStoreId = storeId || updatedProduct.store_id;
  const { data: logEntry, error: logError } = await supabase
    .from('inventory_logs')
    .insert({
      product_id: productId,
      store_id: resolvedStoreId,
      change_amount: parsedNew - parsedPrev,
      previous_stock: parsedPrev,
      new_stock: parsedNew,
      reason: String(reason || 'Merchant Stock Adjustment').trim(),
      actor_id: actorId || null
    })
    .select('*')
    .single();

  if (logError) {
    throw toError(logError, 'Stock updated, but failed to write inventory log.');
  }

  return {
    product: normalizeProduct(updatedProduct),
    log: logEntry
  };
}

/**
 * Subscribes to Supabase Realtime `postgres_changes` on `public.products` (`event: '*'`)
 * and returns a synchronous cleanup function.
 *
 * @param {(event: { eventType: string, productId: string|undefined, stockQuantity: number|undefined, newRecord: object|null, oldRecord: object|null }) => void} onStockChange
 * @returns {() => void}
 */
export function subscribeToProductStock(onStockChange) {
  const channelName = `products-stock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'products' },
      (payload) => {
        if (typeof onStockChange !== 'function') return;
        const newRecord = payload?.new && Object.keys(payload.new).length > 0 ? payload.new : null;
        const oldRecord = payload?.old && Object.keys(payload.old).length > 0 ? payload.old : null;
        onStockChange({
          eventType: payload.eventType,
          productId: newRecord?.id || oldRecord?.id,
          stockQuantity:
            newRecord?.stock_quantity !== undefined ? Number(newRecord.stock_quantity) : undefined,
          newRecord,
          oldRecord
        });
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Persists a confirmed multi-vendor order together with its delivery address and Google Maps coordinates.
 */
export async function createOrderRecord({
  userId,
  customerName,
  customerEmail,
  storeId = null,
  items = [],
  totalAmount = 0,
  deliveryAddress
}) {
  if (!userId) return null;
  const lat = Number(deliveryAddress?.latitude);
  const lng = Number(deliveryAddress?.longitude);
  const mapsUrl =
    Number.isFinite(lat) && Number.isFinite(lng)
      ? `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`
      : null;

  const { data, error } = await supabase
    .from('orders')
    .insert({
      user_id: userId,
      customer_name: customerName || '',
      customer_email: customerEmail || '',
      store_id: storeId || null,
      items,
      total_amount: Number(totalAmount) || 0,
      delivery_address: deliveryAddress || {},
      delivery_latitude: Number.isFinite(lat) ? lat : null,
      delivery_longitude: Number.isFinite(lng) ? lng : null,
      delivery_maps_url: mapsUrl,
      status: 'CONFIRMED'
    })
    .select('*')
    .single();

  if (error) {
    throw toError(error, 'Stock updated, but failed to save order delivery record.');
  }
  return data;
}

export async function fetchMerchantOrders(storeIds = []) {
  const { data: orders, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) {
    throw toError(error, 'Failed to load orders.');
  }
  const rows = Array.isArray(orders) ? orders : [];
  if (!Array.isArray(storeIds) || storeIds.length === 0) return rows;
  return rows.filter((o) => !o.store_id || storeIds.includes(o.store_id));
}

export async function fetchMyOrders(userId) {
  if (!userId) return [];
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    throw toError(error, 'Failed to load your order history.');
  }
  return data || [];
}
