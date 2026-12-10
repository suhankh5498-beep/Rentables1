import { createClient } from '@supabase/supabase-js';
import ws from 'ws';

export const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://arruzxjnrfcnyhvneway.supabase.co'
)
  .trim()
  .replace(/\/+$/, '');

const SERVICE_OR_ANON_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_5LcQy5d1DMABoUHi5ULX6w_crmOQigb'
).trim();

export const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());

const CLIENT_OPTIONS = {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  },
  realtime: {
    transport: ws
  }
};

export const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_OR_ANON_KEY, CLIENT_OPTIONS);

/**
 * Returns a Supabase client scoped to the caller's Bearer JWT when
 * SUPABASE_SERVICE_ROLE_KEY is not configured, so RLS policies still work cleanly.
 */
export function getRequestSupabaseClient(req) {
  if (hasServiceRoleKey) return supabaseAdmin;
  const authHeader = req?.headers?.authorization || '';
  if (!authHeader) return supabaseAdmin;
  return createClient(SUPABASE_URL, SERVICE_OR_ANON_KEY, {
    ...CLIENT_OPTIONS,
    global: { headers: { Authorization: authHeader } }
  });
}
