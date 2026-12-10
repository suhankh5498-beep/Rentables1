-- RENTABLES Two-Stage Listing, Gmail Approval & Courier Pickup Pipeline
-- PostgreSQL / Supabase Migration

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'listing_status') THEN
    CREATE TYPE listing_status AS ENUM (
      'PENDING_APPROVAL',
      'APPROVED_PICKUP_SCHEDULED',
      'PICKED_UP_INSPECTING',
      'LIVE',
      'REJECTED'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.listings (
  -- Core Product Fields
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  daily_rate NUMERIC(10, 2) NOT NULL CHECK (daily_rate > 0),
  security_deposit NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (security_deposit >= 0),
  condition_notes TEXT NOT NULL DEFAULT '',
  status listing_status NOT NULL DEFAULT 'PENDING_APPROVAL',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,

  -- Public Owner Identity
  owner_id TEXT NOT NULL,
  owner_display_name TEXT NOT NULL,
  owner_avatar_url TEXT DEFAULT '',
  owner_city_area TEXT NOT NULL,
  owner_verified BOOLEAN NOT NULL DEFAULT FALSE,

  -- Private Logistics (NEVER exposed on public endpoints)
  pickup_full_address TEXT NOT NULL,
  pickup_pincode TEXT NOT NULL,
  owner_phone TEXT NOT NULL,
  preferred_pickup_date DATE NOT NULL,
  preferred_pickup_slot TEXT NOT NULL,
  courier_partner TEXT DEFAULT '',
  courier_tracking_id TEXT DEFAULT '',
  pickup_scheduled_at TIMESTAMPTZ,
  inspection_notes TEXT DEFAULT '',
  rejection_reason TEXT DEFAULT '',
  admin_email_sent BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_listings_status ON public.listings (status);
CREATE INDEX IF NOT EXISTS idx_listings_owner_id ON public.listings (owner_id);
CREATE INDEX IF NOT EXISTS idx_listings_category_status ON public.listings (category, status);

-- Public-safe View (security_invoker + strips all private pickup & logistics columns)
CREATE OR REPLACE VIEW public.public_live_listings
WITH (security_invoker = true) AS
SELECT
  id,
  title,
  category,
  description,
  images,
  daily_rate,
  security_deposit,
  condition_notes,
  status,
  created_at,
  approved_at,
  published_at,
  owner_id,
  owner_display_name,
  owner_avatar_url,
  owner_city_area,
  owner_verified
FROM public.listings
WHERE status = 'LIVE';

-- Column-level least privilege: anon and authenticated Data API clients can SELECT only public columns
REVOKE SELECT ON public.listings FROM anon, authenticated;
GRANT SELECT (
  id,
  title,
  category,
  description,
  images,
  daily_rate,
  security_deposit,
  condition_notes,
  status,
  created_at,
  approved_at,
  published_at,
  owner_id,
  owner_display_name,
  owner_avatar_url,
  owner_city_area,
  owner_verified
) ON public.listings TO anon, authenticated;
GRANT SELECT ON public.public_live_listings TO anon, authenticated;

-- Row-Level Security (RLS)
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;

-- Policy 1: Public visitors (anon) can only read LIVE rows
DROP POLICY IF EXISTS "Public can read LIVE listings" ON public.listings;
CREATE POLICY "Public can read LIVE listings"
  ON public.listings
  FOR SELECT
  TO anon
  USING (status = 'LIVE');

-- Policy 2: Authenticated users can read LIVE listings, their own listings, or all if admin
DROP POLICY IF EXISTS "Owners can read own listings" ON public.listings;
DROP POLICY IF EXISTS "Authenticated read live own or admin listings" ON public.listings;
CREATE POLICY "Authenticated read live own or admin listings"
  ON public.listings
  FOR SELECT
  TO authenticated
  USING (
    status = 'LIVE'
    OR (select auth.uid())::text = owner_id
    OR COALESCE((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin'
  );

-- Policy 3: Authenticated owners can submit Stage 1 requests only as PENDING_APPROVAL
DROP POLICY IF EXISTS "Owners can insert pending listings" ON public.listings;
CREATE POLICY "Owners can insert pending listings"
  ON public.listings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid())::text = owner_id
    AND status = 'PENDING_APPROVAL'
  );

-- Policy 4: Admin role (app_metadata.role = 'admin' or server secret key) manages updates and deletes
DROP POLICY IF EXISTS "Admins manage all listings" ON public.listings;
DROP POLICY IF EXISTS "Admins update all listings" ON public.listings;
CREATE POLICY "Admins update all listings"
  ON public.listings
  FOR UPDATE
  TO authenticated
  USING (COALESCE((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin')
  WITH CHECK (COALESCE((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin');

DROP POLICY IF EXISTS "Admins delete all listings" ON public.listings;
CREATE POLICY "Admins delete all listings"
  ON public.listings
  FOR DELETE
  TO authenticated
  USING (COALESCE((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin');
