import express from 'express';
import cors from 'cors';

import healthRoutes from './routes/health.routes.js';
import listingsRoutes from './routes/listings.routes.js';
import ordersRoutes from './routes/orders.routes.js';
import supportRoutes from './routes/support.routes.js';
import adminRoutes from './routes/admin.routes.js';
import kycRoutes from './routes/kyc.routes.js';
import { getRequestSupabaseClient, SUPABASE_URL } from './config/supabaseAdmin.js';

const app = express();

const allowedOrigins = new Set(
  [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://localhost:4000',
    'https://rentables-marketplace.vercel.app',
    'https://rentables1.vercel.app',
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : null,
    process.env.VITE_APP_URL,
    process.env.APP_URL,
    process.env.APP_BASE_URL
  ]
    .filter(Boolean)
    .map((o) => o.replace(/\/+$/, ''))
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin.replace(/\/+$/, ''))) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  })
);

app.use(express.json({ limit: '10mb' }));

// Mount all pure-JS Rentables API routes
app.use('/api/health', healthRoutes);
app.use('/api/listings', listingsRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/kyc', kycRoutes);

// Compatibility endpoint for legacy state loader
app.get('/api/state', async (req, res, next) => {
  try {
    const db = getRequestSupabaseClient(req);
    const { data: listings } = await db
      .from('gear_listings')
      .select('*')
      .eq('listing_status', 'approved')
      .order('created_at', { ascending: false });

    return res.json({
      ok: true,
      listings: listings || [],
      rentals: [],
      user: {
        id: '',
        name: '',
        phone: '',
        email: '',
        location: 'Bengaluru',
        avatarUrl: ''
      },
      authenticated: false,
      isAdmin: false,
      role: 'user',
      metrics: {
        totalListings: (listings || []).length,
        liveListings: (listings || []).length,
        pendingListings: 0
      },
      supabase: {
        configured: Boolean(SUPABASE_URL),
        source: 'gear_listings'
      }
    });
  } catch (err) {
    return next(err);
  }
});

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Rentables API endpoint not found.' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[Rentables API Error]:', err);
  res.status(err?.status || 500).json({
    error: err?.message || 'Internal Rentables server error.'
  });
});

export default app;
