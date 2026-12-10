import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useDeliveryLocation } from '../context/LocationContext';
import {
  buildGoogleMapsUrl,
  parseGoogleMapsUrl,
  reverseGeocodeNominatim,
  searchNominatim
} from '../utils/locationUtils';

const GOOGLE_MAPS_KEY =
  import.meta.env?.VITE_GOOGLE_MAPS_API_KEY ||
  import.meta.env?.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
  '';

const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 }; // Bengaluru fallback center

let googleLoaderPromise = null;
function loadGoogleMapsSdk(apiKey) {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.maps) return Promise.resolve(window.google);
  if (googleLoaderPromise) return googleLoaderPromise;

  googleLoaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) resolve(window.google);
      else reject(new Error('Google Maps SDK failed to initialize.'));
    };
    script.onerror = () => reject(new Error('Failed to load Google Maps script.'));
    document.head.appendChild(script);
  });
  return googleLoaderPromise;
}

let leafletLoaderPromise = null;
function loadLeafletSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoaderPromise) return leafletLoaderPromise;

  leafletLoaderPromise = new Promise((resolve, reject) => {
    if (!document.getElementById('rbl-leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'rbl-leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      if (window.L) resolve(window.L);
      else reject(new Error('Leaflet failed to initialize.'));
    };
    script.onerror = () => reject(new Error('Failed to load Leaflet map library.'));
    document.head.appendChild(script);
  });
  return leafletLoaderPromise;
}

function extractGoogleAddressParts(result) {
  const comps = result?.address_components || [];
  const getComp = (...types) =>
    comps.find((c) => types.some((t) => c.types.includes(t)))?.long_name || '';

  const area =
    getComp('sublocality_level_1', 'sublocality', 'neighborhood') ||
    getComp('route', 'locality');
  const city = getComp('locality', 'administrative_area_level_2') || 'Bengaluru';
  const state = getComp('administrative_area_level_1');
  const pincode = getComp('postal_code');

  return {
    formatted_address: result?.formatted_address || [area, city, state, pincode].filter(Boolean).join(', '),
    area: area || city,
    city,
    state,
    pincode
  };
}

export default function LocationPickerModal() {
  const {
    activeAddress,
    savedAddresses,
    saving,
    pickerOpen,
    editingAddress,
    closePicker,
    selectAddress,
    saveAddress,
    deleteAddress,
    setDefaultAddress
  } = useDeliveryLocation();

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const engineRef = useRef('leaflet'); // 'google' | 'leaflet'

  const [step, setStep] = useState(1); // 1: Map Pin & Saved List | 2: Complete Address Details
  const [mapEngine, setMapEngine] = useState(GOOGLE_MAPS_KEY ? 'google' : 'leaflet');
  const [mapReady, setMapReady] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [mapError, setMapError] = useState('');

  const [pinData, setPinData] = useState({
    formatted_address: 'Indiranagar, Bengaluru, Karnataka 560038',
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560038',
    latitude: DEFAULT_CENTER.lat,
    longitude: DEFAULT_CENTER.lng
  });

  // Step 2 details form
  const [flatDetails, setFlatDetails] = useState('');
  const [landmark, setLandmark] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [label, setLabel] = useState('Home');
  const [isDefault, setIsDefault] = useState(true);
  const [formError, setFormError] = useState('');

  // Initialize modal state whenever opened
  useEffect(() => {
    if (!pickerOpen) return;
    const base = editingAddress || activeAddress;
    setStep(editingAddress ? 2 : 1);
    setMapError('');
    setFormError('');
    setSuggestions([]);
    setSearchText('');

    if (base && Number.isFinite(Number(base.latitude)) && Number.isFinite(Number(base.longitude))) {
      setPinData({
        formatted_address: base.formatted_address || '',
        area: base.area || base.city || 'Selected Pin',
        city: base.city || 'Bengaluru',
        state: base.state || '',
        pincode: base.pincode || '',
        latitude: Number(base.latitude),
        longitude: Number(base.longitude)
      });
      setFlatDetails(base.flat_details || '');
      setLandmark(base.landmark || '');
      setDeliveryNote(base.delivery_note || '');
      setLabel(base.label || 'Home');
      setIsDefault(editingAddress ? Boolean(editingAddress.is_default) : true);
    } else {
      setFlatDetails('');
      setLandmark('');
      setDeliveryNote('');
      setLabel('Home');
      setIsDefault(true);
    }
  }, [pickerOpen, editingAddress, activeAddress]);

  const reverseGeocodeCoords = useCallback(async (lat, lng) => {
    setGeoBusy(true);
    setMapError('');
    try {
      if (engineRef.current === 'google' && window.google?.maps) {
        const geocoder = new window.google.maps.Geocoder();
        const res = await geocoder.geocode({ location: { lat, lng } });
        const best = res?.results?.[0];
        if (best) {
          const parts = extractGoogleAddressParts(best);
          setPinData({
            ...parts,
            latitude: Number(lat),
            longitude: Number(lng)
          });
          return;
        }
      }
      const nom = await reverseGeocodeNominatim(lat, lng);
      setPinData(nom);
    } catch {
      setPinData((prev) => ({
        ...prev,
        latitude: Number(lat),
        longitude: Number(lng),
        formatted_address:
          prev.formatted_address || `Pinned Location (${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)})`
      }));
    } finally {
      setGeoBusy(false);
    }
  }, []);

  const moveMapPin = useCallback((lat, lng, zoom = 16) => {
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return;

    if (engineRef.current === 'google' && mapInstanceRef.current && markerRef.current) {
      const pos = { lat: numLat, lng: numLng };
      markerRef.current.setPosition(pos);
      mapInstanceRef.current.panTo(pos);
      mapInstanceRef.current.setZoom(zoom);
    } else if (engineRef.current === 'leaflet' && mapInstanceRef.current && markerRef.current) {
      markerRef.current.setLatLng([numLat, numLng]);
      mapInstanceRef.current.setView([numLat, numLng], zoom, { animate: true });
    }
  }, []);

  // Mount Interactive Map Engine (Google Maps JS API or Leaflet OpenStreetMap fallback)
  useEffect(() => {
    if (!pickerOpen || step !== 1) return undefined;
    let cancelled = false;

    async function initMap() {
      const container = mapContainerRef.current;
      if (!container) return;
      setMapReady(false);

      const startLat = Number(pinData.latitude) || DEFAULT_CENTER.lat;
      const startLng = Number(pinData.longitude) || DEFAULT_CENTER.lng;

      if (GOOGLE_MAPS_KEY) {
        try {
          const google = await loadGoogleMapsSdk(GOOGLE_MAPS_KEY);
          if (cancelled) return;
          engineRef.current = 'google';
          setMapEngine('google');

          const map = new google.maps.Map(container, {
            center: { lat: startLat, lng: startLng },
            zoom: 15,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false
          });
          const marker = new google.maps.Marker({
            position: { lat: startLat, lng: startLng },
            map,
            draggable: true,
            title: 'Drag to adjust delivery pin'
          });

          marker.addListener('dragend', () => {
            const p = marker.getPosition();
            if (p) void reverseGeocodeCoords(p.lat(), p.lng());
          });

          map.addListener('click', (ev) => {
            if (!ev.latLng) return;
            const lat = ev.latLng.lat();
            const lng = ev.latLng.lng();
            marker.setPosition({ lat, lng });
            void reverseGeocodeCoords(lat, lng);
          });

          mapInstanceRef.current = map;
          markerRef.current = marker;
          setMapReady(true);
          return;
        } catch (err) {
          console.warn('Google Maps fallback triggered:', err.message);
        }
      }

      // Built-in Leaflet + OpenStreetMap Fallback
      try {
        const L = await loadLeafletSdk();
        if (cancelled) return;
        engineRef.current = 'leaflet';
        setMapEngine('leaflet');

        if (mapInstanceRef.current && mapInstanceRef.current.remove) {
          mapInstanceRef.current.remove();
        }

        const map = L.map(container, {
          center: [startLat, startLng],
          zoom: 15,
          zoomControl: true
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19
        }).addTo(map);

        const customIcon = L.divIcon({
          className: 'rbl-custom-pin',
          html: `<div style="width:34px;height:34px;border-radius:9999px;background:#134252;border:3px solid #28B49E;display:flex;align-items:center;justify-content:center;color:#F4A255;box-shadow:0 6px 16px rgba(19,66,82,0.45);font-weight:900;font-size:16px;">📍</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 30]
        });

        const marker = L.marker([startLat, startLng], {
          draggable: true,
          icon: customIcon
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          void reverseGeocodeCoords(pos.lat, pos.lng);
        });

        map.on('click', (e) => {
          marker.setLatLng(e.latlng);
          void reverseGeocodeCoords(e.latlng.lat, e.latlng.lng);
        });

        mapInstanceRef.current = map;
        markerRef.current = marker;
        setMapReady(true);

        // Fix Leaflet container sizing after modal transition
        setTimeout(() => {
          map.invalidateSize?.();
        }, 180);
      } catch {
        if (!cancelled) {
          setMapError('Unable to load map tiles right now. You can still use GPS or paste a Google Maps link.');
        }
      }
    }

    void initMap();

    return () => {
      cancelled = true;
      if (engineRef.current === 'leaflet' && mapInstanceRef.current?.remove) {
        mapInstanceRef.current.remove();
      }
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, [pickerOpen, step, reverseGeocodeCoords]);

  // Debounced Autocomplete & Google Maps Link Extraction
  useEffect(() => {
    if (!pickerOpen || step !== 1) return undefined;
    const raw = searchText.trim();
    if (!raw) {
      setSuggestions([]);
      return undefined;
    }

    // Check if user pasted a Google Maps URL or raw lat,lng coordinates
    const parsedUrlCoords = parseGoogleMapsUrl(raw);
    if (parsedUrlCoords) {
      setSuggestions([]);
      moveMapPin(parsedUrlCoords.latitude, parsedUrlCoords.longitude, 17);
      void reverseGeocodeCoords(parsedUrlCoords.latitude, parsedUrlCoords.longitude);
      return undefined;
    }

    if (raw.length < 3) {
      setSuggestions([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        if (engineRef.current === 'google' && window.google?.maps?.places) {
          const svc = new window.google.maps.places.AutocompleteService();
          svc.getPlacePredictions({ input: raw }, (preds) => {
            const list = (preds || []).map((p) => ({
              placeId: p.place_id,
              title: p.structured_formatting?.main_text || p.description,
              subtitle: p.description,
              googlePlaceId: p.place_id
            }));
            setSuggestions(list);
            setSearching(false);
          });
          return;
        }
        const results = await searchNominatim(raw);
        setSuggestions(results);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchText, pickerOpen, step, moveMapPin, reverseGeocodeCoords]);

  const handleSelectSuggestion = async (item) => {
    setSuggestions([]);
    setSearchText(item.title || item.subtitle || '');
    if (item.googlePlaceId && window.google?.maps) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ placeId: item.googlePlaceId }, (res, status) => {
        if (status === 'OK' && res?.[0]) {
          const loc = res[0].geometry.location;
          const lat = loc.lat();
          const lng = loc.lng();
          const parts = extractGoogleAddressParts(res[0]);
          setPinData({ ...parts, latitude: lat, longitude: lng });
          moveMapPin(lat, lng, 16);
        }
      });
      return;
    }
    setPinData({
      formatted_address: item.formatted_address,
      area: item.area,
      city: item.city,
      state: item.state,
      pincode: item.pincode,
      latitude: item.latitude,
      longitude: item.longitude
    });
    moveMapPin(item.latitude, item.longitude, 16);
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsBusy(true);
    setMapError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        moveMapPin(lat, lng, 17);
        await reverseGeocodeCoords(lat, lng);
        setGpsBusy(false);
      },
      (err) => {
        setGpsBusy(false);
        if (err.code === err.PERMISSION_DENIED) {
          setMapError('Location permission was denied. Enable browser location access or drag the map pin manually.');
        } else if (err.code === err.TIMEOUT) {
          setMapError('Location request timed out. Try searching your street or dragging the pin.');
        } else {
          setMapError('Unable to detect your GPS location right now.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePickSaved = (addr) => {
    selectAddress(addr);
    closePicker();
  };

  const handleConfirmSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!flatDetails.trim()) {
      setFormError('House / Flat / Floor No. is required for accurate delivery.');
      return;
    }

    try {
      await saveAddress({
        id: editingAddress?.id,
        label,
        formatted_address: pinData.formatted_address,
        area: pinData.area,
        city: pinData.city,
        state: pinData.state,
        pincode: pinData.pincode,
        flat_details: flatDetails.trim(),
        landmark: landmark.trim(),
        delivery_note: deliveryNote.trim(),
        latitude: pinData.latitude,
        longitude: pinData.longitude,
        is_default: isDefault
      });
      closePicker();
    } catch (err) {
      setFormError(err?.message || 'Unable to save address.');
    }
  };

  if (!pickerOpen) return null;

  return (
    <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        onClick={closePicker}
        className="fixed inset-0 bg-[#134252]/65 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose Delivery Location"
        className="relative z-10 w-full sm:max-w-3xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 bg-[#134252] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#28B49E]/20 border border-[#28B49E]/40 text-[#F4A255] flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">pin_drop</span>
            </div>
            <div>
              <h2 className="font-heading font-extrabold text-base leading-tight">
                {step === 1 ? 'Choose Delivery Location' : 'Complete Delivery Details'}
              </h2>
              <p className="text-[11px] text-white/75">
                {step === 1
                  ? 'Drop a pin, use GPS, or paste a Google Maps link'
                  : 'Add flat/house details for hyperlocal courier drop-off'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePicker}
            aria-label="Close Location Picker"
            className="p-1.5 rounded-full hover:bg-white/15 text-white/80 hover:text-white"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4 text-xs">
          {step === 1 ? (
            <>
              {/* Search + GPS Controls */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <div className="flex items-center bg-[#F8FAFC] border border-slate-300 focus-within:border-[#28B49E] focus-within:bg-white rounded-xl px-3 py-2 gap-2">
                    <span className="material-symbols-outlined text-[18px] text-[#134252]/60">
                      search
                    </span>
                    <input
                      type="text"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Search street, area, pincode, or paste Google Maps URL..."
                      className="w-full bg-transparent text-xs sm:text-sm text-[#134252] focus:outline-none"
                    />
                    {searching && (
                      <span className="w-4 h-4 border-2 border-[#28B49E]/30 border-t-[#28B49E] rounded-full animate-spin shrink-0" />
                    )}
                  </div>

                  {suggestions.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl border border-slate-200 shadow-xl z-30 max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {suggestions.map((s) => (
                        <button
                          key={s.placeId}
                          type="button"
                          onClick={() => void handleSelectSuggestion(s)}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-[#F8FAFC] flex items-start gap-2.5"
                        >
                          <span className="material-symbols-outlined text-[17px] text-[#28B49E] shrink-0 mt-0.5">
                            location_on
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-[#134252] truncate">{s.title}</p>
                            <p className="text-[11px] text-slate-500 line-clamp-1">{s.subtitle}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={gpsBusy}
                  onClick={handleUseCurrentLocation}
                  className="px-4 py-2.5 rounded-xl bg-[#28B49E]/15 hover:bg-[#28B49E]/25 border border-[#28B49E]/40 text-[#134252] font-extrabold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                  <span
                    className={`material-symbols-outlined text-[17px] text-[#28B49E] ${
                      gpsBusy ? 'animate-pulse' : ''
                    }`}
                  >
                    my_location
                  </span>
                  <span>{gpsBusy ? 'Detecting GPS...' : 'Use Current Location'}</span>
                </button>
              </div>

              {mapError && (
                <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/35 text-[#B42318] font-semibold">
                  {mapError}
                </div>
              )}

              {/* Interactive Map Container */}
              <div className="relative w-full h-60 sm:h-72 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <div ref={mapContainerRef} className="w-full h-full z-0" />
                {!mapReady && (
                  <div className="absolute inset-0 bg-[#F8FAFC] flex flex-col items-center justify-center gap-2 text-slate-500">
                    <span className="w-6 h-6 border-2 border-[#134252]/25 border-t-[#28B49E] rounded-full animate-spin" />
                    <span className="text-xs font-semibold">Loading interactive map...</span>
                  </div>
                )}

                {/* Map Engine Indicator Pill */}
                <div className="absolute bottom-2.5 left-2.5 z-[400] px-2.5 py-1 rounded-full bg-white/95 border border-slate-200 shadow-xs text-[10px] font-bold text-[#134252] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#28B49E]" />
                  <span>
                    {mapEngine === 'google'
                      ? 'Google Maps Live Pin'
                      : 'OpenStreetMap • Add VITE_GOOGLE_MAPS_API_KEY in .env.local for Google tiles'}
                  </span>
                </div>
              </div>

              {/* Selected Pin Address Preview Card */}
              <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-heading font-extrabold text-sm text-[#134252]">
                      {pinData.area || pinData.city}
                    </span>
                    {pinData.pincode && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F4A255]/20 text-[#134252] text-[10px] font-extrabold">
                        PIN {pinData.pincode}
                      </span>
                    )}
                    {geoBusy && (
                      <span className="text-[10px] font-bold text-[#28B49E]">
                        Updating address...
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                    {pinData.formatted_address}
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 mt-1">
                    Lat: {Number(pinData.latitude).toFixed(5)}, Lng: {Number(pinData.longitude).toFixed(5)}
                  </p>
                </div>

                <div className="flex sm:flex-col gap-2 shrink-0">
                  <a
                    href={buildGoogleMapsUrl(pinData.latitude, pinData.longitude)}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#134252] font-bold text-[11px] flex items-center justify-center gap-1"
                  >
                    <span>Verify in Google Maps ↗</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-4 py-2.5 rounded-xl bg-[#134252] hover:bg-[#1a5568] text-white font-extrabold text-xs transition-colors"
                  >
                    Enter Flat / House No. →
                  </button>
                </div>
              </div>

              {/* Saved Addresses List */}
              {savedAddresses.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <h3 className="font-heading font-extrabold text-xs uppercase tracking-wider text-[#134252]/75 mb-2.5">
                    Saved Delivery Addresses ({savedAddresses.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr) => {
                      const isActive = activeAddress?.id === addr.id;
                      return (
                        <div
                          key={addr.id}
                          className={`p-3 rounded-2xl border transition-all flex flex-col justify-between gap-2 ${
                            isActive
                              ? 'bg-[#28B49E]/10 border-[#28B49E]'
                              : 'bg-white border-slate-200 hover:border-[#134252]/30'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handlePickSaved(addr)}
                            className="text-left"
                          >
                            <div className="flex items-center gap-1.5 mb-1">
                              <span className="font-heading font-extrabold text-xs text-[#134252]">
                                {addr.label}
                              </span>
                              {addr.is_default && (
                                <span className="px-2 py-0.5 rounded-full bg-[#134252] text-white text-[9px] font-extrabold">
                                  Default
                                </span>
                              )}
                              {isActive && (
                                <span className="px-2 py-0.5 rounded-full bg-[#28B49E] text-white text-[9px] font-extrabold ml-auto">
                                  Selected
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-semibold text-[#134252] line-clamp-1">
                              {addr.flat_details ? `${addr.flat_details}, ` : ''}
                              {addr.area || addr.city}
                            </p>
                            <p className="text-[10px] text-slate-500 line-clamp-1">
                              {addr.formatted_address}
                            </p>
                          </button>

                          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 text-[10px] font-bold">
                            {!addr.is_default && (
                              <button
                                type="button"
                                onClick={() => void setDefaultAddress(addr.id)}
                                className="text-[#28B49E] hover:underline"
                              >
                                Make Default
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setPinData({
                                  formatted_address: addr.formatted_address,
                                  area: addr.area || '',
                                  city: addr.city || 'Bengaluru',
                                  state: addr.state || '',
                                  pincode: addr.pincode || '',
                                  latitude: addr.latitude,
                                  longitude: addr.longitude
                                });
                                setFlatDetails(addr.flat_details || '');
                                setLandmark(addr.landmark || '');
                                setDeliveryNote(addr.delivery_note || '');
                                setLabel(addr.label || 'Home');
                                setIsDefault(Boolean(addr.is_default));
                                setStep(2);
                              }}
                              className="text-[#134252] hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteAddress(addr.id)}
                              className="text-[#E2664B] hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Step 2: Complete Delivery Details Form */
            <form onSubmit={handleConfirmSave} className="flex flex-col gap-4">
              <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase text-[#28B49E] block">
                    Pinned Location
                  </span>
                  <p className="font-bold text-xs text-[#134252] truncate">
                    {pinData.area || pinData.city} {pinData.pincode ? `• ${pinData.pincode}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-1">
                    {pinData.formatted_address}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-[#134252] font-bold text-[11px] shrink-0"
                >
                  Adjust Pin
                </button>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-[#E2664B]/10 border border-[#E2664B]/35 text-xs text-[#B42318] font-semibold">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-bold text-[#134252] mb-1">
                  House / Flat / Floor No. *
                </label>
                <input
                  type="text"
                  required
                  value={flatDetails}
                  onChange={(e) => setFlatDetails(e.target.value)}
                  placeholder="e.g. Flat 402, 4th Floor, Emerald Heights"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#134252] mb-1">
                    Building / Street / Landmark (Optional)
                  </label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="e.g. Near 100ft Road Metro Station"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#134252] mb-1">
                    Receiver Phone / Delivery Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={deliveryNote}
                    onChange={(e) => setDeliveryNote(e.target.value)}
                    placeholder="e.g. Call 9876543210 on arrival"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm text-[#134252] focus:outline-none focus:bg-white focus:border-[#28B49E]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#134252] mb-1.5">Save Address As</label>
                <div className="flex gap-2">
                  {['Home', 'Work', 'Other'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setLabel(tag)}
                      className={`px-4 py-2 rounded-full text-xs font-extrabold border transition-colors ${
                        label === tag
                          ? 'bg-[#134252] text-white border-[#134252]'
                          : 'bg-[#F8FAFC] text-[#134252] border-slate-200 hover:border-[#28B49E]'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#134252] font-semibold">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="w-4 h-4 accent-[#28B49E]"
                />
                <span>Set as my default delivery address</span>
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#134252] font-bold text-xs"
                >
                  ← Back to Map
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-3 rounded-xl bg-[#28B49E] hover:bg-[#229e8a] disabled:opacity-55 text-white font-extrabold text-sm shadow-sm transition-colors"
                >
                  {saving ? 'Saving Address...' : 'Confirm & Deliver Here'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
