import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { purchaseProductStock, createOrderRecord } from '../services/inventoryService';
import { useRentables } from './RentablesContext';
import { useAuth } from './AuthContext';
import { useDeliveryLocation } from './LocationContext';

const MV_CART_KEY = 'rentables_mv_cart_v1';
const MV_CART_EVENT = 'mv-cart-updated';

const CartContext = createContext(null);

function readCartStorage() {
  try {
    const raw = localStorage.getItem(MV_CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCartStorage(items) {
  try {
    localStorage.setItem(MV_CART_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(MV_CART_EVENT, { detail: items }));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeGearForCart(gear) {
  const images =
    Array.isArray(gear.images) && gear.images.length > 0
      ? gear.images
      : gear.image_url
      ? [gear.image_url]
      : ['/assets/images/asset_01.jpg'];

  return {
    id: gear.id,
    slug: gear.id,
    title: gear.title || 'Community Gear',
    category: gear.category || 'Gear',
    condition: gear.condition || 'Like New',
    price: Number(gear.price_per_day ?? gear.price ?? 0),
    security_deposit: Number(gear.security_deposit || 0),
    stock_quantity: Math.max(1, Number(gear.stock_quantity ?? 1)),
    images,
    store_id: gear.store_id || null,
    store_name: gear.owner_name || gear.store_name || 'Rentables Owner',
    pickup_location: gear.pickup_location || '',
    source: 'gear_listings'
  };
}

export function getEffectiveUnitPrice(item) {
  const price = Number(item?.price) || 0;
  const discount = item?.discount_price != null ? Number(item.discount_price) : null;
  if (discount !== null && discount > 0 && discount < price) {
    return discount;
  }
  return price;
}

export function CartProvider({ children }) {
  const { showToast } = useRentables();
  const { user, profile } = useAuth();
  const { activeAddress, openPicker } = useDeliveryLocation();
  const [items, setItems] = useState(() => readCartStorage());
  const [cartOpen, setCartOpen] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [lastOrderConfirmation, setLastOrderConfirmation] = useState(null);

  // Sync across tabs or external window events
  useEffect(() => {
    const handleCustom = (e) => {
      if (Array.isArray(e.detail)) {
        setItems(e.detail);
      }
    };
    const handleStorage = (e) => {
      if (e.key === MV_CART_KEY) {
        setItems(readCartStorage());
      }
    };
    window.addEventListener(MV_CART_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(MV_CART_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const persist = useCallback((updater) => {
    setItems((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      writeCartStorage(next);
      return next;
    });
  }, []);

  const openCart = useCallback(() => setCartOpen(true), []);
  const closeCart = useCallback(() => setCartOpen(false), []);

  const addToCart = useCallback(
    (product, requestedQty = 1, shouldOpen = false, rentalDays = 1) => {
      if (!product || !product.id) return;
      const isGearListing =
        product.source === 'gear_listings' || product.price_per_day != null;
      const maxStock = isGearListing
        ? Math.max(1, Number(product.stock_quantity ?? 1))
        : Math.max(0, Number(product.stock_quantity ?? 0));
      if (maxStock <= 0) {
        showToast('This item is currently out of stock.', 'error');
        return;
      }

      const qtyToAdd = Math.max(1, Number(requestedQty) || 1);
      const daysToUse = Math.max(1, Math.round(Number(rentalDays) || 1));
      const basePrice = Number(product.price_per_day ?? product.price ?? 0);
      const images = Array.isArray(product.images) && product.images.length > 0
        ? product.images
        : product.image_url
        ? [product.image_url]
        : product.imageUrl
        ? [product.imageUrl]
        : ['/assets/images/asset_01.jpg'];

      const storeName =
        product.stores?.store_name ||
        product.store_name ||
        product.owner_name ||
        product.brand ||
        'Verified Owner';

      const storeSlug = product.stores?.slug || product.store_slug || '';

      let toastMsg = `Added "${product.title}" to Bag`;
      let toastType = 'success';

      persist((prev) => {
        const existingIdx = prev.findIndex((i) => i.id === product.id);
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          const nextQty = Math.min(maxStock, existing.qty + qtyToAdd);
          const nextDays = rentalDays > 1 ? daysToUse : existing.rentalDays || 1;
          toastMsg = `Updated "${product.title}" in Bag (${nextDays} day${nextDays > 1 ? 's' : ''})`;
          const copy = [...prev];
          copy[existingIdx] = {
            ...existing,
            title: product.title || existing.title,
            price: basePrice || Number(existing.price) || 0,
            security_deposit: Number(product.security_deposit ?? existing.security_deposit ?? 0),
            condition: product.condition || existing.condition || 'Like New',
            pickup_location: product.pickup_location || existing.pickup_location || '',
            discount_price:
              product.discount_price !== undefined
                ? product.discount_price
                : existing.discount_price,
            images,
            stock_quantity: maxStock,
            store_name: storeName,
            store_slug: storeSlug,
            slug: product.slug || existing.slug || product.id,
            rentalDays: nextDays,
            qty: nextQty,
            source: isGearListing ? 'gear_listings' : existing.source || 'products'
          };
          return copy;
        }

        const clampedQty = Math.min(maxStock, qtyToAdd);
        return [
          ...prev,
          {
            id: product.id,
            slug: product.slug || product.id,
            title: product.title || 'Untitled Product',
            brand: product.brand || '',
            category: product.category || '',
            condition: product.condition || 'Like New',
            pickup_location: product.pickup_location || '',
            price: basePrice,
            security_deposit: Number(product.security_deposit || 0),
            discount_price: product.discount_price != null ? Number(product.discount_price) : null,
            images,
            stock_quantity: maxStock,
            store_id: product.store_id || product.stores?.id || null,
            store_name: storeName,
            store_slug: storeSlug,
            rentalDays: daysToUse,
            qty: clampedQty,
            source: isGearListing ? 'gear_listings' : 'products'
          }
        ];
      });

      showToast(toastMsg, toastType);
      if (shouldOpen) setCartOpen(true);
    },
    [persist, showToast]
  );

  const updateRentalDays = useCallback(
    (productId, nextDays) => {
      const clamped = Math.max(1, Math.min(30, Math.round(Number(nextDays) || 1)));
      persist((prev) =>
        prev.map((item) =>
          item.id === productId ? { ...item, rentalDays: clamped } : item
        )
      );
    },
    [persist]
  );

  const updateQty = useCallback(
    (productId, nextQty) => {
      const parsed = Number(nextQty);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        persist((prev) => prev.filter((item) => item.id !== productId));
        return;
      }
      persist((prev) =>
        prev.map((item) => {
          if (item.id !== productId) return item;
          const cap = Math.max(1, Number(item.stock_quantity) || 1);
          const clamped = Math.min(cap, Math.max(1, Math.floor(parsed)));
          if (parsed > cap) {
            showToast(`Only ${cap} unit(s) available in stock.`, 'info');
          }
          return { ...item, qty: clamped };
        })
      );
    },
    [persist, showToast]
  );

  const removeFromCart = useCallback(
    (productId) => {
      persist((prev) => prev.filter((item) => item.id !== productId));
    },
    [persist]
  );

  const clearCart = useCallback(() => {
    persist([]);
  }, [persist]);

  const placeOrder = useCallback(async () => {
    if (items.length === 0) return false;
    if (!activeAddress || !Number.isFinite(Number(activeAddress.latitude))) {
      showToast('Please select a delivery location pin before placing your order.', 'info');
      openPicker();
      return false;
    }

    setCheckingOut(true);
    try {
      const purchasedItems = [];
      let orderSubtotal = 0;
      for (const item of items) {
        await purchaseProductStock(item.id, item.qty);
        const unit = getEffectiveUnitPrice(item);
        orderSubtotal += unit * (Number(item.qty) || 1);
        purchasedItems.push({
          id: item.id,
          title: item.title,
          qty: item.qty,
          unit_price: unit,
          store_id: item.store_id || null,
          store_name: item.store_name || ''
        });
      }

      let savedOrder = null;
      if (user?.id) {
        savedOrder = await createOrderRecord({
          userId: user.id,
          customerName: profile?.full_name || user.email?.split('@')[0] || 'Customer',
          customerEmail: user.email || '',
          storeId: purchasedItems[0]?.store_id || null,
          items: purchasedItems,
          totalAmount: orderSubtotal,
          deliveryAddress: activeAddress
        });
      }

      setLastOrderConfirmation({
        id: savedOrder?.id || `ORD-${Date.now().toString(36).toUpperCase()}`,
        items: purchasedItems,
        totalAmount: orderSubtotal,
        deliveryAddress: activeAddress,
        createdAt: new Date().toISOString()
      });

      persist([]);
      showToast(
        `Order placed for ${purchasedItems.length} item(s)! Live stock & delivery pin saved.`,
        'success'
      );
      return true;
    } catch (err) {
      showToast(err?.message || 'Unable to place order. Please check available stock.', 'error');
      return false;
    } finally {
      setCheckingOut(false);
    }
  }, [items, activeAddress, openPicker, user, profile, persist, showToast]);

  const totals = useMemo(() => {
    let totalItems = 0;
    let subtotal = 0;
    let mrpTotal = 0;
    let totalDeposit = 0;
    for (const item of items) {
      const qty = Number(item.qty) || 1;
      const days = Math.max(1, Number(item.rentalDays) || 1);
      const unit = getEffectiveUnitPrice(item);
      const mrp = Number(item.price) || unit;
      totalItems += qty;
      subtotal += unit * qty * days;
      mrpTotal += mrp * qty * days;
      totalDeposit += Number(item.security_deposit || 0) * qty;
    }
    return {
      totalItems,
      subtotal,
      totalDeposit,
      mrpTotal,
      savings: Math.max(0, mrpTotal - subtotal)
    };
  }, [items]);

  const value = useMemo(
    () => ({
      items,
      cartOpen,
      setCartOpen,
      openCart,
      closeCart,
      checkingOut,
      lastOrderConfirmation,
      clearOrderConfirmation: () => setLastOrderConfirmation(null),
      addToCart,
      updateQty,
      updateRentalDays,
      removeFromCart,
      clearCart,
      placeOrder,
      ...totals
    }),
    [
      items,
      cartOpen,
      openCart,
      closeCart,
      checkingOut,
      lastOrderConfirmation,
      addToCart,
      updateQty,
      updateRentalDays,
      removeFromCart,
      clearCart,
      placeOrder,
      totals
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
