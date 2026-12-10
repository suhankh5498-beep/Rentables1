import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { calculateDistanceKm, getDeliveryEstimate } from '../utils/locationUtils';

const ACTIVE_ADDR_KEY = 'rentables_delivery_location_v1';

const LocationContext = createContext(null);

function readSavedLocalAddress() {
  try {
    const raw = localStorage.getItem(ACTIVE_ADDR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Number.isFinite(Number(parsed.latitude)) &&
      Number.isFinite(Number(parsed.longitude)) &&
      parsed.formatted_address
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeSavedLocalAddress(addr) {
  try {
    if (!addr) {
      localStorage.removeItem(ACTIVE_ADDR_KEY);
    } else {
      localStorage.setItem(ACTIVE_ADDR_KEY, JSON.stringify(addr));
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function LocationProvider({ children }) {
  const { user } = useAuth();

  const [activeAddress, setActiveAddress] = useState(() => readSavedLocalAddress());
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);

  const openPicker = useCallback((addressToEdit = null) => {
    setEditingAddress(addressToEdit && addressToEdit.id ? addressToEdit : null);
    setPickerOpen(true);
  }, []);

  const closePicker = useCallback(() => {
    setPickerOpen(false);
    setEditingAddress(null);
  }, []);

  const fetchUserAddresses = useCallback(async () => {
    if (!user?.id) {
      setSavedAddresses([]);
      return [];
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_addresses')
        .select('*')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false })
        .order('updated_at', { ascending: false });

      if (error) throw error;
      let rows = Array.isArray(data) ? data : [];

      // If user picked a guest address in localStorage before signing in, migrate it once cleanly
      const localPending = readSavedLocalAddress();
      if (rows.length === 0 && localPending && !localPending.id) {
        const insertPayload = {
          user_id: user.id,
          label: localPending.label || 'Home',
          formatted_address: localPending.formatted_address,
          area: localPending.area || '',
          city: localPending.city || 'Bengaluru',
          state: localPending.state || '',
          pincode: localPending.pincode || '',
          flat_details: localPending.flat_details || '',
          landmark: localPending.landmark || '',
          delivery_note: localPending.delivery_note || '',
          latitude: Number(localPending.latitude),
          longitude: Number(localPending.longitude),
          is_default: true
        };
        const { data: inserted, error: insertErr } = await supabase
          .from('user_addresses')
          .insert(insertPayload)
          .select('*')
          .single();
        if (!insertErr && inserted) {
          rows = [inserted];
        }
      }

      setSavedAddresses(rows);

      if (rows.length > 0) {
        const currentLocal = readSavedLocalAddress();
        const matching = currentLocal?.id ? rows.find((r) => r.id === currentLocal.id) : null;
        const chosen = matching || rows.find((r) => r.is_default) || rows[0];
        setActiveAddress(chosen);
        writeSavedLocalAddress(chosen);
      }

      return rows;
    } catch (err) {
      console.error('Failed loading user_addresses:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void fetchUserAddresses();
  }, [fetchUserAddresses]);

  const selectAddress = useCallback((addr) => {
    if (!addr) return;
    setActiveAddress(addr);
    writeSavedLocalAddress(addr);
  }, []);

  const saveAddress = useCallback(
    async (payload) => {
      const normalized = {
        label: (payload.label || 'Home').trim(),
        formatted_address: (payload.formatted_address || '').trim(),
        area: (payload.area || '').trim(),
        city: (payload.city || 'Bengaluru').trim(),
        state: (payload.state || '').trim(),
        pincode: (payload.pincode || '').trim(),
        flat_details: (payload.flat_details || '').trim(),
        landmark: (payload.landmark || '').trim(),
        delivery_note: (payload.delivery_note || '').trim(),
        latitude: Number(payload.latitude),
        longitude: Number(payload.longitude),
        is_default: Boolean(payload.is_default)
      };

      if (!normalized.formatted_address || !Number.isFinite(normalized.latitude)) {
        throw new Error('Please drop the map pin on a valid location.');
      }

      // Guest session fallback in localStorage
      if (!user?.id) {
        setActiveAddress(normalized);
        writeSavedLocalAddress(normalized);
        return normalized;
      }

      setSaving(true);
      try {
        let savedRow = null;
        if (payload.id) {
          const { data, error } = await supabase
            .from('user_addresses')
            .update(normalized)
            .eq('id', payload.id)
            .eq('user_id', user.id)
            .select('*')
            .single();
          if (error) throw error;
          savedRow = data;
        } else {
          const shouldBeDefault = normalized.is_default || savedAddresses.length === 0;
          const { data, error } = await supabase
            .from('user_addresses')
            .insert({
              ...normalized,
              user_id: user.id,
              is_default: shouldBeDefault
            })
            .select('*')
            .single();
          if (error) throw error;
          savedRow = data;
        }

        await fetchUserAddresses();
        if (savedRow) {
          setActiveAddress(savedRow);
          writeSavedLocalAddress(savedRow);
        }
        return savedRow;
      } finally {
        setSaving(false);
      }
    },
    [user?.id, savedAddresses.length, fetchUserAddresses]
  );

  const deleteAddress = useCallback(
    async (addressId) => {
      if (!user?.id || !addressId) return;
      setSaving(true);
      try {
        const { error } = await supabase
          .from('user_addresses')
          .delete()
          .eq('id', addressId)
          .eq('user_id', user.id);
        if (error) throw error;

        const remaining = await fetchUserAddresses();
        if (activeAddress?.id === addressId) {
          const fallback = remaining[0] || null;
          setActiveAddress(fallback);
          writeSavedLocalAddress(fallback);
        }
      } finally {
        setSaving(false);
      }
    },
    [user?.id, activeAddress?.id, fetchUserAddresses]
  );

  const setDefaultAddress = useCallback(
    async (addressId) => {
      if (!user?.id || !addressId) return;
      setSaving(true);
      try {
        const { data, error } = await supabase
          .from('user_addresses')
          .update({ is_default: true })
          .eq('id', addressId)
          .eq('user_id', user.id)
          .select('*')
          .single();
        if (error) throw error;

        await fetchUserAddresses();
        if (data) {
          setActiveAddress(data);
          writeSavedLocalAddress(data);
        }
      } finally {
        setSaving(false);
      }
    },
    [user?.id, fetchUserAddresses]
  );

  const getStoreEstimate = useCallback(
    (store) => {
      if (!activeAddress || !store) return getDeliveryEstimate(null);
      const km = calculateDistanceKm(
        activeAddress.latitude,
        activeAddress.longitude,
        store.latitude,
        store.longitude
      );
      return getDeliveryEstimate(km);
    },
    [activeAddress]
  );

  const value = {
    activeAddress,
    savedAddresses,
    loading,
    saving,
    pickerOpen,
    editingAddress,
    openPicker,
    closePicker,
    selectAddress,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
    fetchUserAddresses,
    getStoreEstimate
  };

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useDeliveryLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useDeliveryLocation must be used within a LocationProvider');
  }
  return ctx;
}
