import { Router } from 'express';
import { getRequestSupabaseClient } from '../config/supabaseAdmin.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();
const COMMISSION_RATE = 0.025; // 2.5%

function computeSplitAndCommission(totalAmount) {
  const total = Math.max(0, Math.round(Number(totalAmount) || 0));
  const upfront = Math.ceil(total / 2);
  const balance = total - upfront;
  const commissionAmount = Number((total * COMMISSION_RATE).toFixed(2));
  const ownerPayoutAmount = Number((total - commissionAmount).toFixed(2));
  return { total, upfront, balance, commissionRate: 2.5, commissionAmount, ownerPayoutAmount };
}

// Authenticated: POST /api/orders
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item.' });
    }

    const days = Math.max(1, Math.round(Number(body.rental_days || 1)));
    const itemsTotal = items.reduce((sum, item) => {
      const unit = Number(item.unit_price ?? item.discount_price ?? item.price ?? 0);
      const qty = Math.max(1, Number(item.qty || item.quantity || 1));
      const itemDays = Math.max(1, Number(item.rental_days || item.rentalDays || days));
      return sum + unit * qty * itemDays;
    }, 0);
    const fee = Math.max(0, Math.round(Number(body.delivery_fee || 0)));
    const split = computeSplitAndCommission(itemsTotal + fee);
    const method = String(body.upfront_payment_method || 'COD').toUpperCase();
    const isCod = method === 'COD';

    const { data, error } = await db
      .from('orders')
      .insert({
        user_id: req.user.id,
        owner_id: items[0]?.owner_id || null,
        customer_name:
          String(body.customer_name || '').trim() ||
          req.user.user_metadata?.full_name ||
          req.user.email?.split('@')[0] ||
          'Rentables Customer',
        customer_email: req.user.email || '',
        store_id: items[0]?.store_id || null,
        items,
        total_amount: split.total,
        upfront_amount: split.upfront,
        balance_amount: split.balance,
        commission_rate: split.commissionRate,
        commission_amount: split.commissionAmount,
        owner_payout_amount: split.ownerPayoutAmount,
        owner_payout_status: 'pending',
        rental_days: days,
        rental_status: 'booked',
        upfront_payment_method: method,
        upfront_payment_status: isCod ? 'cod_due_at_delivery' : 'pending_verification',
        upfront_utr: isCod ? null : String(body.upfront_utr || '').trim() || null,
        balance_payment_status: 'unpaid',
        delivery_address: body.delivery_address || {},
        delivery_latitude: body.delivery_latitude ?? null,
        delivery_longitude: body.delivery_longitude ?? null,
        status: isCod ? 'CONFIRMED_COD_50' : 'CONFIRMED_UPI_50'
      })
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(201).json({ order: data });
  } catch (err) {
    return next(err);
  }
});

// Authenticated: GET /api/orders/mine
router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { data, error } = await db
      .from('orders')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ orders: data || [] });
  } catch (err) {
    return next(err);
  }
});

// Authenticated: PATCH /api/orders/:id/settle-balance
router.patch('/:id/settle-balance', requireAuth, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { id } = req.params;
    const method = String(req.body?.method || 'COD_PICKUP').toUpperCase();
    const isCodPickup = method === 'COD_PICKUP';

    const { data, error } = await db
      .from('orders')
      .update({
        balance_payment_method: method,
        balance_utr: isCodPickup ? null : String(req.body?.utr || '').trim() || null,
        balance_payment_status: isCodPickup ? 'cod_due_at_pickup' : 'pending_verification'
      })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ order: data });
  } catch (err) {
    return next(err);
  }
});

// Admin only: PATCH /api/orders/:id/admin-status
router.patch('/:id/admin-status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { id } = req.params;
    const allowedFields = [
      'upfront_payment_status',
      'upfront_paid_at',
      'balance_payment_status',
      'balance_paid_at',
      'rental_status',
      'status',
      'owner_payout_status',
      'owner_payout_paid_at'
    ];
    const patch = {};
    for (const key of allowedFields) {
      if (req.body && key in req.body) patch[key] = req.body[key];
    }

    const { data, error } = await db
      .from('orders')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.json({ order: data });
  } catch (err) {
    return next(err);
  }
});

export default router;
