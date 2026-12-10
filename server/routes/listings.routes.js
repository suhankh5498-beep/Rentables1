import { Router } from 'express';
import { getRequestSupabaseClient } from '../config/supabaseAdmin.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();

// Public: GET approved listings
router.get('/', async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { data, error } = await db
      .from('gear_listings')
      .select('*')
      .eq('listing_status', 'approved')
      .order('created_at', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ listings: data || [] });
  } catch (err) {
    return next(err);
  }
});

// Authenticated: GET my listings
router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { data, error } = await db
      .from('gear_listings')
      .select('*')
      .or(`owner_id.eq.${req.user.id},user_id.eq.${req.user.id}`)
      .order('created_at', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ listings: data || [] });
  } catch (err) {
    return next(err);
  }
});

// Authenticated: POST pending listing
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const pricePerDay = Number(body.price_per_day);
    if (!title || !pricePerDay || pricePerDay <= 0) {
      return res.status(400).json({ error: 'Valid title and price_per_day are required.' });
    }

    const images = Array.isArray(body.images) ? body.images.filter(Boolean) : [];
    const payload = {
      user_id: req.user.id,
      owner_id: req.user.id,
      owner_name:
        String(body.owner_name || '').trim() ||
        req.user.user_metadata?.full_name ||
        req.user.email?.split('@')[0] ||
        'Rentables Member',
      owner_email: req.user.email || '',
      title,
      category: String(body.category || 'Electronics').trim(),
      condition: String(body.condition || 'Good').trim(),
      price_per_day: pricePerDay,
      security_deposit: Math.max(0, Number(body.security_deposit || 0)),
      description: String(body.description || '').trim(),
      pickup_location: String(body.pickup_location || '').trim(),
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      images,
      image_url: images[0] || body.image_url || '',
      listing_status: 'pending_approval',
      is_active: true
    };

    const { data, error } = await db
      .from('gear_listings')
      .insert(payload)
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(201).json({ listing: data });
  } catch (err) {
    return next(err);
  }
});

// Admin only: PATCH /:id/decision
router.patch('/:id/decision', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { id } = req.params;
    const { decision, rejection_reason = null } = req.body || {};
    if (!['approved', 'rejected', 'pending_approval'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be approved, rejected, or pending_approval.' });
    }

    const { data, error } = await db
      .from('gear_listings')
      .update({
        listing_status: decision,
        rejection_reason: decision === 'rejected' ? String(rejection_reason || '').trim() || null : null,
        reviewed_by: req.user.id,
        reviewed_at: new Date().toISOString()
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ listing: data });
  } catch (err) {
    return next(err);
  }
});

export default router;
