import { Router } from 'express';
import { getRequestSupabaseClient } from '../config/supabaseAdmin.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();

// Admin only: GET /api/admin/summary
router.get('/summary', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const [{ count: pendingListingsCount, error: listingsErr }, { data: orders, error: ordersErr }] =
      await Promise.all([
        db
          .from('gear_listings')
          .select('*', { count: 'exact', head: true })
          .eq('listing_status', 'pending_approval'),
        db.from('orders').select('total_amount, commission_amount, owner_payout_amount, owner_payout_status, rental_status, status')
      ]);

    if (listingsErr) return res.status(400).json({ error: listingsErr.message });
    if (ordersErr) return res.status(400).json({ error: ordersErr.message });

    const activeOrders = (orders || []).filter(
      (o) => o.rental_status !== 'cancelled' && o.status !== 'CANCELLED'
    );

    const summary = activeOrders.reduce(
      (acc, o) => {
        const total = Number(o.total_amount || 0);
        const comm = Number(o.commission_amount ?? (total * 0.025).toFixed(2));
        const payout = Number(o.owner_payout_amount ?? (total - comm).toFixed(2));
        acc.grossVolume += total;
        acc.commissionTotal += comm;
        if (o.rental_status === 'completed') acc.realizedCommission += comm;
        else acc.pendingCommission += comm;
        if (o.owner_payout_status !== 'paid_to_owner') acc.ownerPayoutsPending += payout;
        return acc;
      },
      {
        pendingListingsCount: pendingListingsCount || 0,
        totalOrders: activeOrders.length,
        grossVolume: 0,
        commissionTotal: 0,
        realizedCommission: 0,
        pendingCommission: 0,
        ownerPayoutsPending: 0
      }
    );

    return res.json(summary);
  } catch (err) {
    return next(err);
  }
});

export default router;
