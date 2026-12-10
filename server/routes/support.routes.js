import { Router } from 'express';
import { getRequestSupabaseClient } from '../config/supabaseAdmin.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();

// Public/Authenticated: POST /api/support
router.post('/', async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { name, email, topic = 'Other', message, user_id = null } = req.body || {};
    if (!String(name || '').trim() || !String(email || '').trim() || !String(message || '').trim()) {
      return res.status(400).json({ error: 'Name, email, and message are required.' });
    }

    const { data, error } = await db
      .from('support_tickets')
      .insert({
        user_id,
        name: String(name).trim(),
        email: String(email).trim(),
        topic: String(topic).trim(),
        message: String(message).trim(),
        status: 'open'
      })
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(201).json({ ticket: data });
  } catch (err) {
    return next(err);
  }
});

// Admin only: GET /api/support
router.get('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { data, error } = await db
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ tickets: data || [] });
  } catch (err) {
    return next(err);
  }
});

export default router;
