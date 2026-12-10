import { supabase } from '../lib/supabase';

// API client wrapper matching server.js REST endpoints cleanly

async function request(url, options = {}) {
  let authHeader = {};
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      authHeader = { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Ignore session read error
  }

  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const RentablesAPI = {
  getState: () => request('/api/state', { method: 'GET' }),

  getSupabaseConfig: () => request('/api/supabase/config', { method: 'GET' }),

  login: (payload) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  logout: () =>
    request('/api/auth/logout', {
      method: 'POST'
    }),

  updateLocation: (location) =>
    request('/api/user/location', {
      method: 'POST',
      body: JSON.stringify({ location })
    }),

  sendOtp: (phone, aadhaar) =>
    request('/api/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phone, aadhaar })
    }),

  verifyKyc: (payload) =>
    request('/api/kyc', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  initiateKyc: (payload) =>
    request('/api/kyc/initiate', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  verifyKycOtp: (payload) =>
    request('/api/kyc/verify', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getKycStatus: () => request('/api/kyc/status', { method: 'GET' }),

  submitListingRequest: (payload) =>
    request('/api/listings/request', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getMyListings: () => request('/api/listings/mine', { method: 'GET' }),

  getPublicListingDetail: (id) =>
    request(`/api/listings/${encodeURIComponent(id)}`, { method: 'GET' }),

  deleteListing: (id) =>
    request(`/api/listings/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  addReview: (itemId, payload) =>
    request(`/api/listings/${encodeURIComponent(itemId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getAdminListings: (status = 'ALL') => {
    const query = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/api/admin/listings${query}`, { method: 'GET' });
  },

  getAdminListingDetail: (id) =>
    request(`/api/admin/listings/${encodeURIComponent(id)}`, { method: 'GET' }),

  approvePickup: (id, payload) =>
    request(`/api/admin/listings/${encodeURIComponent(id)}/approve-pickup`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),

  markPickedUp: (id, payload) =>
    request(`/api/admin/listings/${encodeURIComponent(id)}/mark-picked-up`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),

  publishListing: (id, payload) =>
    request(`/api/admin/listings/${encodeURIComponent(id)}/publish`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),

  rejectListing: (id, rejection_reason) =>
    request(`/api/admin/listings/${encodeURIComponent(id)}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ rejection_reason })
    }),

  resendAdminEmail: (id) =>
    request(`/api/admin/listings/${encodeURIComponent(id)}/resend-email`, {
      method: 'POST'
    }),

  bookRental: (payload) =>
    request('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  submitInspection: (rentalId, payload) =>
    request(`/api/inspections/${encodeURIComponent(rentalId)}`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  settleRental: (rentalId, paymentMethod) =>
    request(`/api/rentals/${encodeURIComponent(rentalId)}/settle`, {
      method: 'POST',
      body: JSON.stringify({ paymentMethod })
    })
};
