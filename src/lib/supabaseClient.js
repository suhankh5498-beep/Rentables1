import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = (
  import.meta.env?.VITE_SUPABASE_URL || 'https://arruzxjnrfcnyhvneway.supabase.co'
)
  .trim()
  .replace(/\/+$/, '');
export const SUPABASE_PUBLISHABLE_KEY = (
  import.meta.env?.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_5LcQy5d1DMABoUHi5ULX6w_crmOQigb'
).trim();

/**
 * Shared Supabase browser client configured with PKCE OAuth flow,
 * persisted sessions, auto token refresh, and realtime support.
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storageKey: 'rentables_supabase_auth',
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  },
  realtime: {
    params: {
      eventsPerSecond: 10
    }
  }
});

export default supabase;
