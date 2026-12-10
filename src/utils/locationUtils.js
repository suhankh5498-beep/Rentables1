/**
 * Geo-location, Haversine distance, Google Maps deep-link & fallback geocoding helpers.
 */

export function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const aLat = Number(lat1);
  const aLng = Number(lng1);
  const bLat = Number(lat2);
  const bLng = Number(lng2);

  if (
    !Number.isFinite(aLat) ||
    !Number.isFinite(aLng) ||
    !Number.isFinite(bLat) ||
    !Number.isFinite(bLng)
  ) {
    return null;
  }

  const R = 6371; // Earth radius in km
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c * 10) / 10;
}

export function getDeliveryEstimate(distanceKm) {
  if (distanceKm == null || !Number.isFinite(Number(distanceKm))) {
    return {
      distanceKm: null,
      distanceText: 'Hyperlocal Courier',
      etaLabel: '1–2 Days',
      serviceable: true,
      badgeClass: 'bg-[#F8FAFC] text-[#134252] border border-slate-200'
    };
  }

  const d = Number(distanceKm);
  if (d <= 5) {
    return {
      distanceKm: d,
      distanceText: `${d} km away • Express Delivery`,
      etaLabel: 'Within 2–4 hrs',
      serviceable: true,
      badgeClass: 'bg-[#EAF6EE] text-[#067D62] border border-[#B7E1C7]'
    };
  }
  if (d <= 20) {
    return {
      distanceKm: d,
      distanceText: `${d} km away • Same-Day Courier`,
      etaLabel: 'Same-Day',
      serviceable: true,
      badgeClass: 'bg-[#28B49E]/10 text-[#134252] border border-[#28B49E]/30'
    };
  }
  if (d <= 60) {
    return {
      distanceKm: d,
      distanceText: `${d} km away • Next-Day Courier`,
      etaLabel: 'Tomorrow',
      serviceable: true,
      badgeClass: 'bg-[#F4A255]/15 text-[#9A5B00] border border-[#F4A255]/40'
    };
  }
  return {
    distanceKm: d,
    distanceText: `${d} km away • Standard Shipping (2–3 Days)`,
    etaLabel: '2–3 Days',
    serviceable: true,
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200'
  };
}

export function buildGoogleMapsUrl(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
    return 'https://www.google.com/maps';
  }
  return `https://www.google.com/maps?q=${numLat.toFixed(6)},${numLng.toFixed(6)}`;
}

/**
 * Extracts `{ latitude, longitude }` from pasted Google Maps URLs or raw `lat, lng` coordinates.
 */
export function parseGoogleMapsUrl(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) return null;

  // Match @lat,lng (standard Google Maps share URL)
  let m = text.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (!m) {
    // Match q=lat,lng or ll=lat,lng
    m = text.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  }
  if (!m) {
    // Match !3dlat!4dlng place embed coords
    m = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  }
  if (!m) {
    // Match plain "lat, lng" coordinate input
    m = text.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  }
  if (!m) return null;

  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return null;
  }
  return { latitude: lat, longitude: lng };
}

function normalizeNominatimParts(addr = {}, displayName = '') {
  const area =
    addr.suburb ||
    addr.neighbourhood ||
    addr.quarter ||
    addr.residential ||
    addr.road ||
    addr.city_district ||
    '';
  const city =
    addr.city || addr.town || addr.village || addr.state_district || addr.county || 'Bengaluru';
  const state = addr.state || '';
  const pincode = addr.postcode || '';

  return {
    formatted_address: displayName || [area, city, state, pincode].filter(Boolean).join(', '),
    area: area || city,
    city,
    state,
    pincode
  };
}

export async function reverseGeocodeNominatim(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lng)}&addressdetails=1`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) {
    throw new Error('Unable to fetch address for this location.');
  }
  const data = await res.json();
  const normalized = normalizeNominatimParts(data.address, data.display_name);
  return {
    ...normalized,
    latitude: Number(lat),
    longitude: Number(lng)
  };
}

export async function searchNominatim(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
    q
  )}&addressdetails=1&limit=5`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) return [];
  const list = await res.json();
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    const parts = normalizeNominatimParts(item.address, item.display_name);
    return {
      placeId: String(item.place_id),
      title: parts.area || parts.city,
      subtitle: item.display_name,
      ...parts,
      latitude: Number(item.lat),
      longitude: Number(item.lon)
    };
  });
}
