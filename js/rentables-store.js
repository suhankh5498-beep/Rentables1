/**
 * Rentables API-Backed Client Store
 * Supports Session Auth, Two-Stage Listing Pipeline, Owner Tracker, Admin Pipeline, and Rentals.
 */

(function () {
  let stateCache = {
    listings: [],
    rentals: [],
    authenticated: false,
    isAdmin: false,
    user: {
      id: '',
      name: '',
      phone: '',
      email: '',
      location: 'Laxmi Nagar, Delhi',
      kycVerified: false,
      aadhaarMasked: '',
      safetyShieldActive: false
    },
    metrics: {
      totalEarnings: 0,
      pending50Payouts: 0,
      activeLentItems: 0,
      userListingCount: 0,
      liveListingCount: 0,
      safetyShieldActive: false
    },
    supabase: {
      configured: false,
      source: null
    }
  };

  async function apiRequest(url, options) {
    const res = await fetch(url, Object.assign({
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }
    }, options || {}));
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  window.RentablesStore = {
    init: async function () {
      try {
        const data = await apiRequest('/api/state');
        stateCache = data;
      } catch (e) {
        console.error('Failed to initialize RentablesStore:', e);
      }
      return stateCache;
    },

    getState: () => stateCache,
    getListings: () => stateCache.listings || [],
    getListingById: (id) => (stateCache.listings || []).find(item => item.id === id) || null,
    getRentals: () => stateCache.rentals || [],
    getRentalById: (rentalId) => (stateCache.rentals || []).find(r => r.rentalId === rentalId) || (stateCache.rentals || [])[0] || null,
    getUser: () => stateCache.user || {},
    getMetrics: () => stateCache.metrics || {},
    getSupabaseStatus: () => stateCache.supabase || { configured: false, source: null },
    getSupabaseConfig: () => apiRequest('/api/supabase/config'),
    isAuthenticated: () => Boolean(stateCache.authenticated),
    isAdmin: () => Boolean(stateCache.isAdmin),

    login: async function (payload) {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await this.init();
      return res;
    },

    logout: async function () {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      await this.init();
    },

    setLocation: async function (location) {
      const res = await apiRequest('/api/user/location', {
        method: 'POST',
        body: JSON.stringify({ location })
      });
      stateCache.user = res.user;
      return res.user;
    },

    sendOtp: async function (phone, aadhaar) {
      return await apiRequest('/api/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone, aadhaar })
      });
    },

    verifyKyc: async function (payload) {
      const res = await apiRequest('/api/kyc', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await this.init();
      return res.user;
    },

    // Two-Stage Listing Pipeline: Stage 1 & Owner Tracker
    submitListingRequest: async function (payload) {
      const res = await apiRequest('/api/listings/request', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await this.init();
      return res;
    },

    getMyListings: async function () {
      const res = await apiRequest('/api/listings/mine');
      return res.listings || [];
    },

    getPublicListingDetail: async function (id) {
      return await apiRequest('/api/listings/' + encodeURIComponent(id));
    },

    deleteListing: async function (id) {
      await apiRequest('/api/listings/' + encodeURIComponent(id), { method: 'DELETE' });
      await this.init();
    },

    // Admin Pipeline Actions
    getAdminListings: async function (status) {
      const q = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
      return await apiRequest('/api/admin/listings' + q);
    },

    getAdminListingById: async function (id) {
      return await apiRequest('/api/admin/listings/' + encodeURIComponent(id));
    },

    approvePickup: async function (id, payload) {
      return await apiRequest(`/api/admin/listings/${encodeURIComponent(id)}/approve-pickup`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
    },

    markPickedUp: async function (id, inspectionNotes) {
      return await apiRequest(`/api/admin/listings/${encodeURIComponent(id)}/mark-picked-up`, {
        method: 'PATCH',
        body: JSON.stringify({ inspection_notes: inspectionNotes })
      });
    },

    publishListing: async function (id, inspectionNotes) {
      return await apiRequest(`/api/admin/listings/${encodeURIComponent(id)}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ inspection_notes: inspectionNotes })
      });
    },

    rejectListing: async function (id, reason) {
      return await apiRequest(`/api/admin/listings/${encodeURIComponent(id)}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ rejection_reason: reason })
      });
    },

    resendAdminEmail: async function (id) {
      return await apiRequest(`/api/admin/listings/${encodeURIComponent(id)}/resend-email`, {
        method: 'POST',
        body: JSON.stringify({})
      });
    },

    // Reviews, Bookings, Inspections, Settlements
    addReview: async function (itemId, rating, comment, author) {
      const res = await apiRequest('/api/listings/' + encodeURIComponent(itemId) + '/reviews', {
        method: 'POST',
        body: JSON.stringify({ rating, comment, author })
      });
      await this.init();
      return res.reviews;
    },

    createBooking: async function (payload) {
      const res = await apiRequest('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await this.init();
      return res.rental;
    },

    submitInspection: async function (rentalId, payload) {
      const res = await apiRequest('/api/inspections/' + encodeURIComponent(rentalId), {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await this.init();
      return res.rental;
    },

    settleRental: async function (rentalId, paymentMethod) {
      const res = await apiRequest('/api/rentals/' + encodeURIComponent(rentalId) + '/settle', {
        method: 'POST',
        body: JSON.stringify({ paymentMethod })
      });
      await this.init();
      return res.rental;
    }
  };
})();
