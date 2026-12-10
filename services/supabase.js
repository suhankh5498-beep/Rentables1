let createClientFn = null;
try {
  ({ createClient: createClientFn } = require('@supabase/supabase-js'));
} catch {
  createClientFn = null;
}

let cachedClient = null;
let cachedConfigKey = '';

function getConfig() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim().replace(/\/+$/, '');
  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const configured = /^https?:\/\//i.test(url) && Boolean(publishableKey);
  return { configured, url, publishableKey };
}

function getClient() {
  if (!createClientFn) return null;
  const { configured, url, publishableKey } = getConfig();
  if (!configured) return null;

  const key = `${url}|${publishableKey}`;
  if (!cachedClient || cachedConfigKey !== key) {
    cachedClient = createClientFn(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    cachedConfigKey = key;
  }
  return cachedClient;
}

function isConfigured() {
  return getConfig().configured;
}

function getPublicConfig() {
  const { configured, url, publishableKey } = getConfig();
  return {
    configured,
    url: configured ? url : null,
    publishableKey: configured ? publishableKey : null
  };
}

/**
 * Fetches live listings from the public-safe Supabase view `public.public_live_listings`.
 * Uses @supabase/supabase-js when installed, or falls back to PostgREST fetch with the apikey header.
 */
async function fetchPublicLiveListings() {
  const { configured, url, publishableKey } = getConfig();
  if (!configured) return [];

  try {
    const client = getClient();
    if (client) {
      const { data, error } = await client
        .from('public_live_listings')
        .select('*')
        .order('created_at', { ascending: false });

      if (error || !Array.isArray(data)) {
        if (error) console.warn('Supabase public_live_listings query skipped:', error.message);
        return [];
      }
      return data;
    }

    const res = await fetch(`${url}/rest/v1/public_live_listings?select=*&order=created_at.desc`, {
      headers: { apikey: publishableKey }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn('Supabase fetch failed, falling back to local db:', err.message);
    return [];
  }
}

/**
 * Combines local LIVE listings with remote Supabase LIVE listings without duplicates.
 */
function mergeLiveListings(localListings, remoteListings, serializeFn) {
  const seen = new Set();
  const merged = [];

  for (const item of localListings || []) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(serializeFn(item));
  }

  for (const row of remoteListings || []) {
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    merged.push(serializeFn(row));
  }

  return merged;
}

function getServiceConfig() {
  const { url, publishableKey } = getConfig();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return {
    configured: /^https?:\/\//i.test(url) && Boolean(serviceRoleKey),
    url,
    publishableKey,
    serviceRoleKey
  };
}

async function serviceRest(restPath, { method = 'GET', body, prefer } = {}) {
  const { configured, url, serviceRoleKey } = getServiceConfig();
  if (!configured) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured in .env.local');
  }
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json'
  };
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${url}/rest/v1/${restPath.replace(/^\/+/, '')}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  if (!res.ok) {
    const msg = json?.message || json?.error_description || json?.error || `Supabase REST ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

async function verifySupabaseJwtUser(accessToken) {
  const { url, publishableKey } = getConfig();
  const token = String(accessToken || '').replace(/^Bearer\s+/i, '').trim();
  if (!url || !publishableKey || !token) return null;
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`
      }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

module.exports = {
  isConfigured,
  getPublicConfig,
  getServiceConfig,
  serviceRest,
  verifySupabaseJwtUser,
  fetchPublicLiveListings,
  mergeLiveListings
};
