import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { RentablesAPI } from '../api/client';
import { supabase as supabaseClient } from '../lib/supabaseClient';
import { SPLASH_SHOW_KEY, SPLASH_PLAYED_KEY } from '../components/PostLoginSplash';

export const CATEGORIES = [
  { id: 'all', label: 'All Gear', icon: 'apps' },
  { id: 'cameras', label: 'Cameras', icon: 'photo_camera' },
  { id: 'gaming', label: 'Gaming', icon: 'sports_esports' },
  { id: 'camping', label: 'Camping', icon: 'camping' },
  { id: 'audio', label: 'Audio', icon: 'headphones' },
  { id: 'party', label: 'Party', icon: 'celebration' },
  { id: 'tools', label: 'Tools', icon: 'construction' },
  { id: 'drones', label: 'Drones', icon: 'flight' }
];

const BAG_KEY = 'rentables_bag_v1';
const WISHLIST_KEY = 'rentables_wishlist_v1';

const RentablesContext = createContext(null);

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function getRentalPricing(dailyRate, durationDays) {
  const rate = Number(dailyRate) || 0;
  let totalFee = rate * durationDays;
  if (durationDays === 3) totalFee = Math.round(rate * 2.6);
  else if (durationDays === 7) totalFee = Math.round(rate * 5.2);
  else if (durationDays === 30) totalFee = Math.round(rate * 16);
  const upfront50 = Math.round(totalFee * 0.5);
  return {
    totalFee,
    upfront50,
    balance50: totalFee - upfront50
  };
}

export function RentablesProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [listings, setListings] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [user, setUser] = useState({ name: '', email: '', location: 'Bengaluru', kycVerified: false });
  const [authenticated, setAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [metrics, setMetrics] = useState({ activeListings: 0, totalRentals: 0 });
  const [supabase, setSupabase] = useState({ configured: false, source: null });

  const [bag, setBag] = useState(() => readStorage(BAG_KEY, []));
  const [wishlist, setWishlist] = useState(() => readStorage(WISHLIST_KEY, []));
  const [drawer, setDrawer] = useState(null); // 'bag' | 'wishlist' | 'login' | null
  const [toasts, setToasts] = useState([]);

  // Post-Login Brand Splash & Staggered Reveal choreography state
  const [splashActive, setSplashActive] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('replayIntro') === 'true') return true;
      const shouldShow = sessionStorage.getItem(SPLASH_SHOW_KEY) === 'true';
      const alreadyPlayed = sessionStorage.getItem(SPLASH_PLAYED_KEY) === 'true';
      return shouldShow && !alreadyPlayed;
    } catch {
      return false;
    }
  });
  const [revealReady, setRevealReady] = useState(false);
  const [revealEpoch, setRevealEpoch] = useState(0);
  const splashActiveRef = useRef(splashActive);
  splashActiveRef.current = splashActive;

  const triggerLoginIntro = useCallback((force = false) => {
    try {
      const alreadyPlayed = sessionStorage.getItem(SPLASH_PLAYED_KEY) === 'true';
      if (!force && alreadyPlayed) return;
      sessionStorage.setItem(SPLASH_SHOW_KEY, 'true');
      if (force) sessionStorage.removeItem(SPLASH_PLAYED_KEY);
    } catch {
      // Ignore storage failures
    }
    setRevealReady(false);
    setSplashActive(true);
  }, []);

  const onSplashRevealStart = useCallback(() => {
    setRevealReady(true);
    setRevealEpoch((n) => n + 1);
  }, []);

  const onSplashComplete = useCallback(() => {
    setSplashActive(false);
    setRevealReady(true);
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshState = useCallback(async () => {
    try {
      const data = await RentablesAPI.getState();
      setListings(data.listings || []);
      setRentals(data.rentals || []);
      setUser(data.user || { name: '', email: '', location: 'Bengaluru', kycVerified: false });
      setAuthenticated(!!data.authenticated);
      setIsAdmin(!!data.isAdmin);
      setMetrics(data.metrics || { activeListings: 0, totalRentals: 0 });
      setSupabase(data.supabase || { configured: false, source: null });
    } catch (err) {
      console.error('Failed to initialize Rentables state:', err);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  useEffect(() => {
    const onCustomTrigger = (ev) => {
      triggerLoginIntro(Boolean(ev?.detail?.force));
    };
    const onAuthSynced = () => {
      void refreshState();
    };
    window.addEventListener('rentables:trigger-intro', onCustomTrigger);
    window.addEventListener('rentables:auth-synced', onAuthSynced);

    // Watch Supabase OAuth / session redirects for fresh SIGNED_IN & SIGNED_OUT
    const { data: authSub } = supabaseClient.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        try {
          if (sessionStorage.getItem(SPLASH_SHOW_KEY) === 'true') {
            triggerLoginIntro(false);
          }
        } catch {
          // Ignore storage failures
        }
      } else if (event === 'SIGNED_OUT') {
        try {
          sessionStorage.removeItem(SPLASH_PLAYED_KEY);
          sessionStorage.removeItem(SPLASH_SHOW_KEY);
        } catch {
          // Ignore storage failures
        }
      }
    });

    return () => {
      window.removeEventListener('rentables:trigger-intro', onCustomTrigger);
      window.removeEventListener('rentables:auth-synced', onAuthSynced);
      authSub?.subscription?.unsubscribe();
    };
  }, [triggerLoginIntro, refreshState]);

  useEffect(() => {
    try {
      localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    } catch {
      // ignore storage quota errors
    }
  }, [bag]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore storage quota errors
    }
  }, [wishlist]);

  const toggleWishlist = useCallback(
    (itemId) => {
      setWishlist((prev) => {
        const exists = prev.includes(itemId);
        const next = exists ? prev.filter((id) => id !== itemId) : [...prev, itemId];
        showToast(exists ? 'Removed from Wishlist' : 'Saved to Wishlist', exists ? 'info' : 'success');
        return next;
      });
    },
    [showToast]
  );

  const addToBag = useCallback(
    (itemId, durationDays = 1, durationLabel = '1 Day', openBag = true) => {
      const item = listings.find((l) => l.id === itemId);
      if (!item) {
        showToast('Item is unavailable or no longer live.', 'error');
        return;
      }
      setBag((prev) => {
        if (prev.some((b) => b.itemId === itemId)) {
          showToast('Item is already in your Rental Bag', 'info');
          return prev;
        }
        showToast(`Added "${item.title}" to Rental Bag`, 'success');
        return [...prev, { itemId, durationDays, durationLabel }];
      });
      if (openBag) setDrawer('bag');
    },
    [listings, showToast]
  );

  const removeFromBag = useCallback((itemId) => {
    setBag((prev) => prev.filter((b) => b.itemId !== itemId));
  }, []);

  const updateBagDuration = useCallback((itemId, days) => {
    const labelMap = { 1: '1 Day', 3: '3 Days', 7: '1 Week', 30: '1 Month' };
    setBag((prev) =>
      prev.map((b) =>
        b.itemId === itemId
          ? { ...b, durationDays: Number(days), durationLabel: labelMap[days] || `${days} Days` }
          : b
      )
    );
  }, []);

  const login = useCallback(
    async (payload) => {
      const res = await RentablesAPI.login(payload);
      try {
        sessionStorage.setItem(SPLASH_SHOW_KEY, 'true');
      } catch {
        // Ignore storage failures
      }
      triggerLoginIntro(false);
      await refreshState();
      showToast(`Signed in as ${res.user?.name || payload.email}`, 'success');
      return res;
    },
    [refreshState, showToast, triggerLoginIntro]
  );

  const logout = useCallback(async () => {
    await RentablesAPI.logout();
    try {
      sessionStorage.removeItem(SPLASH_PLAYED_KEY);
      sessionStorage.removeItem(SPLASH_SHOW_KEY);
    } catch {
      // Ignore storage failures
    }
    await refreshState();
    showToast('Signed out.', 'info');
  }, [refreshState, showToast]);

  const setLocation = useCallback(
    async (location) => {
      await RentablesAPI.updateLocation(location);
      await refreshState();
      showToast(`Delivery location updated to ${location}`, 'success');
    },
    [refreshState, showToast]
  );

  const bookRental = useCallback(
    async (payload) => {
      const res = await RentablesAPI.bookRental(payload);
      await refreshState();
      return res.rental;
    },
    [refreshState]
  );

  const checkoutBag = useCallback(async () => {
    const validEntries = bag.filter((entry) => listings.some((l) => l.id === entry.itemId));
    if (validEntries.length === 0) return null;
    for (const entry of validEntries) {
      await RentablesAPI.bookRental({
        itemId: entry.itemId,
        durationDays: entry.durationDays || 1,
        durationLabel: entry.durationLabel || '1 Day'
      });
    }
    setBag([]);
    await refreshState();
    setDrawer(null);
    showToast(`${validEntries.length} rental(s) booked with 50% escrow upfront!`, 'success');
    return true;
  }, [bag, listings, refreshState, showToast]);

  const value = {
    ready,
    listings,
    rentals,
    user,
    authenticated,
    isAdmin,
    metrics,
    supabase,
    bag,
    wishlist,
    drawer,
    toasts,
    CATEGORIES,
    refreshState,
    showToast,
    setDrawer,
    closeDrawer: () => setDrawer(null),
    toggleWishlist,
    addToBag,
    removeFromBag,
    updateBagDuration,
    checkoutBag,
    login,
    logout,
    setLocation,
    bookRental,
    splashActive,
    revealReady,
    revealEpoch,
    triggerLoginIntro,
    onSplashRevealStart,
    onSplashComplete
  };

  return <RentablesContext.Provider value={value}>{children}</RentablesContext.Provider>;
}

export function useRentables() {
  const ctx = useContext(RentablesContext);
  if (!ctx) {
    throw new Error('useRentables must be used within a RentablesProvider');
  }
  return ctx;
}
