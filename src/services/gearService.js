import { supabase } from '../lib/supabase';
import { notifyAdminOnNewListing } from './notificationService';

/**
 * Compresses an image file cleanly to a Data URL fallback if Supabase Storage is unavailable.
 */
function fileToCompressedDataUrl(file, maxWidth = 960, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(1, img.width));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(String(reader.result || ''));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read selected photo.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Strictly fetches ONLY Admin-approved listings for the public Homepage, Search, and Category feeds.
 */
export async function fetchApprovedGearListings({ category, search } = {}) {
  let query = supabase
    .from('gear_listings')
    .select('*')
    .eq('is_active', true)
    .eq('listing_status', 'approved')
    .order('created_at', { ascending: false });

  if (category && category !== 'all') {
    query = query.ilike('category', String(category).trim());
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || 'Unable to load approved gear listings.');
  }

  let rows = Array.isArray(data) ? data : [];
  const q = String(search || '').trim().toLowerCase();
  if (q) {
    rows = rows.filter((item) => {
      const hay = `${item.title || ''} ${item.category || ''} ${item.description || ''} ${
        item.pickup_location || ''
      } ${item.owner_name || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }
  return rows;
}

export const fetchActiveGearListings = fetchApprovedGearListings;

/**
 * Fetches a single gear listing by ID (RLS restricts unapproved items to owner or admin).
 */
export async function fetchGearListingById(id) {
  if (!id) return null;
  const { data, error } = await supabase
    .from('gear_listings')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Unable to load gear listing.');
  }
  return data || null;
}

/**
 * Fetches all listings submitted by the signed-in user across pending_approval, approved, and rejected.
 */
export async function fetchMyGearListings(userId) {
  if (!userId) return [];
  const { data, error } = await supabase
    .from('gear_listings')
    .select('*')
    .or(`owner_id.eq.${userId},user_id.eq.${userId}`)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Unable to load your gear listings.');
  }
  return Array.isArray(data) ? data : [];
}

/**
 * Fetches all gear listings for the Admin Approval Dashboard, enriched with submitter profile info.
 */
export async function fetchAdminGearListings(statusFilter = 'all') {
  let query = supabase
    .from('gear_listings')
    .select('*')
    .order('created_at', { ascending: false });

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('listing_status', statusFilter);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message || 'Unable to load approval queue.');
  }

  const rows = Array.isArray(data) ? data : [];
  const ownerIds = Array.from(
    new Set(rows.map((r) => r.owner_id || r.user_id).filter(Boolean))
  );

  let profileMap = {};
  if (ownerIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, full_name, email, avatar_url, role')
      .in('id', ownerIds);
    if (Array.isArray(profiles)) {
      profileMap = Object.fromEntries(profiles.map((p) => [p.id, p]));
    }
  }

  return rows.map((row) => {
    const profile = profileMap[row.owner_id || row.user_id] || null;
    return {
      ...row,
      submitter_profile: profile,
      owner_email: row.owner_email || profile?.email || '',
      owner_name: row.owner_name || profile?.full_name || 'Rentables Member'
    };
  });
}

/**
 * Counts listings currently awaiting admin approval.
 */
export async function fetchPendingApprovalCount() {
  const { count, error } = await supabase
    .from('gear_listings')
    .select('id', { count: 'exact', head: true })
    .eq('listing_status', 'pending_approval');

  if (error) return 0;
  return Number(count || 0);
}

export async function uploadGearPhoto(file, userId) {
  if (!file) return '';
  if (!userId) return fileToCompressedDataUrl(file);

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const objectPath = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext || 'jpg'}`;

  try {
    const { error: uploadError } = await supabase.storage
      .from('gear-images')
      .upload(objectPath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data: publicUrlData } = supabase.storage
      .from('gear-images')
      .getPublicUrl(objectPath);

    if (publicUrlData?.publicUrl) {
      return publicUrlData.publicUrl;
    }
  } catch (err) {
    console.warn('Supabase Storage upload fallback to compressed Data URL:', err?.message);
  }

  return fileToCompressedDataUrl(file);
}

export async function createGearListing(payload) {
  const imageList = Array.isArray(payload.images)
    ? payload.images.filter(Boolean).slice(0, 4)
    : payload.image_url
    ? [payload.image_url]
    : [];

  const { data, error } = await supabase
    .from('gear_listings')
    .insert({
      user_id: payload.user_id,
      owner_id: payload.owner_id || payload.user_id,
      owner_name: payload.owner_name || 'Rentables Member',
      owner_email: payload.owner_email || '',
      title: String(payload.title || '').trim(),
      category: String(payload.category || 'Cameras').trim(),
      price_per_day: Number(payload.price_per_day),
      security_deposit: Number(payload.security_deposit || 0),
      condition: payload.condition || 'Like New',
      description: String(payload.description || '').trim(),
      pickup_location: String(payload.pickup_location || '').trim(),
      pickup_latitude:
        payload.pickup_latitude != null ? Number(payload.pickup_latitude) : null,
      pickup_longitude:
        payload.pickup_longitude != null ? Number(payload.pickup_longitude) : null,
      image_url: imageList[0] || payload.image_url || '',
      images: imageList,
      listing_status: 'pending_approval',
      is_active: true
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to submit listing request.');
  }

  // Trigger isolated admin notification hook (no-op until Gmail SMTP is plugged in)
  await notifyAdminOnNewListing(data);

  return data;
}

/**
 * Allows an owner to edit a rejected listing and resubmit it for admin approval.
 */
export async function resubmitGearListing(id, userId, updates) {
  const { data, error } = await supabase
    .from('gear_listings')
    .update({
      title: String(updates.title || '').trim(),
      category: String(updates.category || 'Cameras').trim(),
      price_per_day: Number(updates.price_per_day),
      security_deposit: Number(updates.security_deposit || 0),
      condition: updates.condition || 'Good',
      description: String(updates.description || '').trim(),
      pickup_location: String(updates.pickup_location || '').trim(),
      listing_status: 'pending_approval',
      rejection_reason: null,
      reviewed_by: null,
      reviewed_at: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .or(`owner_id.eq.${userId},user_id.eq.${userId}`)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to resubmit listing.');
  }
  return data;
}

/**
 * Admin-only action: approve, reject (with optional reason), or unpublish back to pending_approval.
 */
export async function reviewGearListing(id, { status, rejectionReason = '', reviewerId }) {
  const nextStatus =
    status === 'approved' || status === 'rejected' || status === 'pending_approval'
      ? status
      : 'pending_approval';

  const { data, error } = await supabase
    .from('gear_listings')
    .update({
      listing_status: nextStatus,
      rejection_reason:
        nextStatus === 'rejected' ? String(rejectionReason || '').trim() || null : null,
      reviewed_by: reviewerId || null,
      reviewed_at: nextStatus === 'pending_approval' ? null : new Date().toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to update listing approval status.');
  }
  return data;
}

export async function deleteGearListing(id, userId) {
  let q = supabase.from('gear_listings').delete().eq('id', id);
  if (userId) q = q.or(`owner_id.eq.${userId},user_id.eq.${userId}`);
  const { error } = await q;
  if (error) {
    throw new Error(error.message || 'Failed to delete gear listing.');
  }
  return true;
}

export function subscribeToGearListings(onChange) {
  const channel = supabase
    .channel(`gear-listings-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'gear_listings' },
      () => {
        if (typeof onChange === 'function') onChange();
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
