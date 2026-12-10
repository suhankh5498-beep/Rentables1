import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
  fetchActiveStores,
  fetchLiveProducts,
  fetchProductDetail,
  fetchStoreBySlug,
  purchaseProductStock,
  merchantSignUp,
  merchantSignIn,
  merchantSignOut,
  getMerchantSession,
  fetchMerchantStoresAndProducts,
  upsertMerchantStore,
  upsertMerchantProductWithSpecs,
  updateProductStock,
  deleteMerchantProduct,
  subscribeToProductStock,
  normalizeProduct
} from '../services/inventoryService';

/**
 * Live catalog feed hook with store list, filtering, and Realtime stock synchronization.
 */
export function useProductsFeed(initialFilters = {}) {
  const [filters, setFilters] = useState({
    category: 'all',
    search: '',
    storeId: '',
    inStockOnly: false,
    sort: 'newest',
    ...initialFilters
  });
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const refresh = useCallback(async (overrideFilters) => {
    const activeFilters = overrideFilters || filtersRef.current;
    setLoading(true);
    setError(null);
    try {
      const [liveProducts, activeStores] = await Promise.all([
        fetchLiveProducts(activeFilters),
        fetchActiveStores()
      ]);
      setProducts(liveProducts);
      setStores(activeStores);
      return { products: liveProducts, stores: activeStores };
    } catch (err) {
      setError(err?.message || 'Unable to load live inventory.');
      return { products: [], stores: [] };
    } finally {
      setLoading(false);
    }
  }, []);

  const applyStockEvent = useCallback(
    (event) => {
      if (!event || !event.productId) return;
      if (event.eventType === 'DELETE') {
        setProducts((prev) => prev.filter((item) => item.id !== event.productId));
        return;
      }
      if (event.eventType === 'INSERT') {
        if (event.newRecord?.is_active) {
          refresh();
        }
        return;
      }
      if (event.eventType === 'UPDATE' && event.newRecord) {
        setProducts((prev) => {
          const exists = prev.some((item) => item.id === event.productId);
          if (!exists) return prev;
          if (event.newRecord.is_active === false) {
            return prev.filter((item) => item.id !== event.productId);
          }
          return prev.map((item) => {
            if (item.id !== event.productId) return item;
            return normalizeProduct({
              ...item,
              ...event.newRecord,
              stores: item.stores,
              product_specs: item.product_specs
            });
          });
        });
      }
    },
    [refresh]
  );

  useEffect(() => {
    refresh(filters);
  }, [filters, refresh]);

  useEffect(() => {
    const unsubscribe = subscribeToProductStock(applyStockEvent);
    return unsubscribe;
  }, [applyStockEvent]);

  return {
    products,
    stores,
    loading,
    error,
    refresh,
    filters,
    setFilters,
    applyStockEvent
  };
}

/**
 * Live product detail hook with Realtime `stock_quantity` updates and atomic checkout via RPC.
 */
export function useProductDetail(slugOrId) {
  const [product, setProduct] = useState(null);
  const [specs, setSpecs] = useState(null);
  const [store, setStore] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const productRef = useRef(null);
  productRef.current = product;

  const refresh = useCallback(async () => {
    if (!slugOrId) {
      setProduct(null);
      setSpecs(null);
      setStore(null);
      setLogs([]);
      setLoading(false);
      return null;
    }

    setLoading(true);
    setError(null);
    try {
      const detail = await fetchProductDetail(slugOrId);
      setProduct(detail.product);
      setSpecs(detail.specs);
      setStore(detail.store);
      setLogs(detail.logs);
      return detail;
    } catch (err) {
      setError(err?.message || 'Unable to load product details.');
      setProduct(null);
      setSpecs(null);
      setStore(null);
      setLogs([]);
      return null;
    } finally {
      setLoading(false);
    }
  }, [slugOrId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const unsubscribe = subscribeToProductStock((event) => {
      const current = productRef.current;
      if (!current || event.productId !== current.id) return;
      if (event.eventType === 'UPDATE' && event.newRecord) {
        setProduct((prev) =>
          prev
            ? normalizeProduct({
                ...prev,
                ...event.newRecord,
                stores: prev.stores,
                product_specs: prev.product_specs
              })
            : prev
        );
        // Refresh inventory logs softly when stock changes remotely
        fetchProductDetail(current.id)
          .then((detail) => {
            if (detail?.logs) setLogs(detail.logs);
          })
          .catch(() => {});
      } else if (event.eventType === 'DELETE') {
        setError('This product is no longer available.');
        setProduct(null);
      }
    });
    return unsubscribe;
  }, []);

  const buyNow = useCallback(async (qty = 1) => {
    const current = productRef.current;
    if (!current) {
      throw new Error('No active product loaded to purchase.');
    }

    const parsedQty = Math.floor(Number(qty));
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      throw new Error('Quantity must be at least 1.');
    }

    const previousProduct = current;
    const optimisticStock = Math.max(0, current.stock_quantity - parsedQty);

    setError(null);
    setProduct((prev) =>
      prev
        ? normalizeProduct({
            ...prev,
            stock_quantity: optimisticStock
          })
        : prev
    );

    try {
      const result = await purchaseProductStock(current.id, parsedQty);
      setProduct((prev) =>
        prev
          ? normalizeProduct({
              ...prev,
              stock_quantity: result.stockQuantity
            })
          : prev
      );
      const updatedDetail = await fetchProductDetail(current.id).catch(() => null);
      if (updatedDetail) {
        setProduct(updatedDetail.product);
        setSpecs(updatedDetail.specs);
        setStore(updatedDetail.store);
        setLogs(updatedDetail.logs);
      }
      return result;
    } catch (err) {
      setProduct(previousProduct);
      const message = err?.message || 'Purchase failed.';
      setError(message);
      throw err;
    }
  }, []);

  return {
    product,
    specs,
    store,
    logs,
    loading,
    error,
    refresh,
    buyNow
  };
}

/**
 * Storefront hook fetching a store by slug and its live active products.
 */
export function useStorefront(slug) {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const storeRef = useRef(null);
  storeRef.current = store;

  const refresh = useCallback(async () => {
    if (!slug) {
      setStore(null);
      setProducts([]);
      setLoading(false);
      return null;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetchStoreBySlug(slug);
      setStore(res.store);
      setProducts(res.products);
      return res;
    } catch (err) {
      setError(err?.message || 'Unable to load storefront.');
      setStore(null);
      setProducts([]);
      return null;
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const unsubscribe = subscribeToProductStock((event) => {
      const currentStore = storeRef.current;
      if (!currentStore) return;
      const targetStoreId = event.newRecord?.store_id || event.oldRecord?.store_id;
      if (targetStoreId && targetStoreId !== currentStore.id) return;

      if (event.eventType === 'INSERT') {
        if (event.newRecord?.is_active && event.newRecord?.store_id === currentStore.id) {
          refresh();
        }
        return;
      }

      if (event.eventType === 'DELETE') {
        setProducts((prev) => prev.filter((item) => item.id !== event.productId));
        return;
      }

      if (event.eventType === 'UPDATE' && event.newRecord) {
        setProducts((prev) => {
          if (event.newRecord.is_active === false) {
            return prev.filter((item) => item.id !== event.productId);
          }
          return prev.map((item) =>
            item.id === event.productId
              ? normalizeProduct({
                  ...item,
                  ...event.newRecord,
                  stores: item.stores,
                  product_specs: item.product_specs
                })
              : item
          );
        });
      }
    });
    return unsubscribe;
  }, [refresh]);

  return {
    store,
    products,
    loading,
    error,
    refresh
  };
}

/**
 * Full merchant portal state, auth, storefront/product CRUD, stock adjustments, and live updates.
 */
export function useMerchantPortal(showToast) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [products, setProducts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const toastRef = useRef(showToast);
  toastRef.current = showToast;
  const userRef = useRef(user);
  userRef.current = user;

  const notify = useCallback((message, type = 'info') => {
    if (typeof toastRef.current === 'function') {
      toastRef.current(message, type);
    }
  }, []);

  const refresh = useCallback(async (overrideUserId) => {
    const ownerId = overrideUserId || userRef.current?.id;
    if (!ownerId) {
      setStores([]);
      setProducts([]);
      setLogs([]);
      setSelectedStoreId('');
      setLoading(false);
      return null;
    }

    setLoading(true);
    try {
      const data = await fetchMerchantStoresAndProducts(ownerId);
      setStores(data.stores);
      setProducts(data.products);
      setLogs(data.logs);
      setSelectedStoreId((prev) => {
        if (prev && data.stores.some((s) => s.id === prev)) return prev;
        return data.stores[0]?.id || '';
      });
      return data;
    } catch (err) {
      notify(err?.message || 'Failed to load merchant inventory.', 'error');
      return null;
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;

    getMerchantSession()
      .then(async ({ session: currentSession, user: currentUser }) => {
        if (!active) return;
        setSession(currentSession);
        setUser(currentUser);
        if (currentUser?.id) {
          await refresh(currentUser.id);
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        notify(err?.message || 'Unable to verify merchant session.', 'error');
        setLoading(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      const nextUser = nextSession?.user || null;
      setUser(nextUser);
      if (nextUser?.id) {
        refresh(nextUser.id);
      } else {
        setStores([]);
        setProducts([]);
        setLogs([]);
        setSelectedStoreId('');
        setLoading(false);
      }
    });

    return () => {
      active = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [notify, refresh]);

  useEffect(() => {
    if (!user?.id) return undefined;
    const unsubscribe = subscribeToProductStock((event) => {
      if (!event?.productId) return;
      setProducts((prev) => {
        const exists = prev.some((item) => item.id === event.productId);
        if (!exists) return prev;
        if (event.eventType === 'DELETE') {
          return prev.filter((item) => item.id !== event.productId);
        }
        if (event.eventType === 'UPDATE' && event.newRecord) {
          return prev.map((item) =>
            item.id === event.productId
              ? normalizeProduct({
                  ...item,
                  ...event.newRecord,
                  stores: item.stores,
                  product_specs: item.product_specs
                })
              : item
          );
        }
        return prev;
      });
    });
    return unsubscribe;
  }, [user?.id]);

  const signIn = useCallback(
    async ({ email, password }) => {
      setBusy(true);
      try {
        const res = await merchantSignIn({ email, password });
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem('rentables_show_login_intro', 'true');
          } catch {
            // Ignore storage errors
          }
          window.dispatchEvent(new CustomEvent('rentables:trigger-intro', { detail: { force: false } }));
        }
        setSession(res.session);
        setUser(res.user);
        if (res.user?.id) {
          await refresh(res.user.id);
        }
        notify('Signed in to Merchant Portal.', 'success');
        return res;
      } catch (err) {
        notify(err?.message || 'Sign-in failed.', 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [notify, refresh]
  );

  const signUp = useCallback(
    async ({ email, password, fullName }) => {
      setBusy(true);
      try {
        const res = await merchantSignUp({ email, password, fullName });
        if (res.session && typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem('rentables_show_login_intro', 'true');
          } catch {
            // Ignore storage errors
          }
          window.dispatchEvent(new CustomEvent('rentables:trigger-intro', { detail: { force: false } }));
        }
        setSession(res.session);
        setUser(res.user);
        if (res.session && res.user?.id) {
          await refresh(res.user.id);
          notify('Merchant account created and signed in!', 'success');
        } else {
          notify('Account created! Check your email to confirm before signing in.', 'info');
        }
        return res;
      } catch (err) {
        notify(err?.message || 'Sign-up failed.', 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [notify, refresh]
  );

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      await merchantSignOut();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem('rentables_intro_played');
          window.sessionStorage.removeItem('rentables_show_login_intro');
        } catch {
          // Ignore storage errors
        }
      }
      setSession(null);
      setUser(null);
      setStores([]);
      setProducts([]);
      setLogs([]);
      setSelectedStoreId('');
      notify('Signed out of Merchant Portal.', 'info');
    } catch (err) {
      notify(err?.message || 'Failed to sign out.', 'error');
      throw err;
    } finally {
      setBusy(false);
    }
  }, [notify]);

  const saveStore = useCallback(
    async (storePayload) => {
      const ownerId = userRef.current?.id;
      if (!ownerId) {
        const err = new Error('Please sign in before creating or updating a storefront.');
        notify(err.message, 'error');
        throw err;
      }
      setBusy(true);
      try {
        const saved = await upsertMerchantStore(ownerId, storePayload);
        await refresh(ownerId);
        setSelectedStoreId(saved.id);
        notify(`Storefront "${saved.store_name}" saved.`, 'success');
        return saved;
      } catch (err) {
        notify(err?.message || 'Failed to save storefront.', 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [notify, refresh]
  );

  const saveProductAndSpecs = useCallback(
    async (storeIdOrPayload, maybeProductPayload, maybeSpecsPayload) => {
      const targetStoreId =
        typeof storeIdOrPayload === 'string' ? storeIdOrPayload : selectedStoreId;
      const productPayload =
        typeof storeIdOrPayload === 'string' ? maybeProductPayload : storeIdOrPayload;
      const specsPayload =
        typeof storeIdOrPayload === 'string' ? maybeSpecsPayload : maybeProductPayload;

      if (!targetStoreId) {
        const err = new Error('Create or select a storefront first.');
        notify(err.message, 'error');
        throw err;
      }

      setBusy(true);
      try {
        const saved = await upsertMerchantProductWithSpecs(
          targetStoreId,
          productPayload,
          specsPayload
        );
        await refresh();
        notify(`Saved "${saved.title}" and technical specifications.`, 'success');
        return saved;
      } catch (err) {
        notify(err?.message || 'Failed to save product.', 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [notify, refresh, selectedStoreId]
  );

  const adjustStock = useCallback(
    async ({ productId, storeId, newStock, previousStock, reason }) => {
      const ownerId = userRef.current?.id || null;
      const targetProduct = products.find((p) => p.id === productId);
      const resolvedPrev =
        previousStock !== undefined ? previousStock : targetProduct?.stock_quantity ?? newStock;
      const resolvedStoreId = storeId || targetProduct?.store_id || selectedStoreId;

      const prevProducts = products;
      setProducts((prev) =>
        prev.map((item) =>
          item.id === productId
            ? normalizeProduct({ ...item, stock_quantity: Math.max(0, Number(newStock) || 0) })
            : item
        )
      );

      setBusy(true);
      try {
        const result = await updateProductStock({
          productId,
          storeId: resolvedStoreId,
          newStock,
          previousStock: resolvedPrev,
          reason,
          actorId: ownerId
        });
        await refresh();
        notify(`Stock updated to ${result.product.stock_quantity} units.`, 'success');
        return result;
      } catch (err) {
        setProducts(prevProducts);
        notify(err?.message || 'Failed to update stock.', 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [notify, products, refresh, selectedStoreId]
  );

  const deleteProduct = useCallback(
    async (productId, storeId) => {
      const targetProduct = products.find((p) => p.id === productId);
      const resolvedStoreId = storeId || targetProduct?.store_id;
      const prevProducts = products;
      setProducts((prev) => prev.filter((item) => item.id !== productId));

      setBusy(true);
      try {
        await deleteMerchantProduct(productId, resolvedStoreId);
        await refresh();
        notify('Product removed from inventory.', 'info');
      } catch (err) {
        setProducts(prevProducts);
        notify(err?.message || 'Failed to delete product.', 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [notify, products, refresh]
  );

  return {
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
  };
}
