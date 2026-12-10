-- Complete Admin-Approved Product Listing Gate + In-App Admin Requests + Schema Cache Reload

-- 1. Ensure public.profiles has role column and admin email is marked admin
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';

UPDATE public.profiles
SET role = 'admin', updated_at = now()
WHERE lower(email) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com', 'kanishkggg81@gmail.com')
  AND role IS DISTINCT FROM 'admin';

-- 2. Update public.is_admin() helper
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    lower(coalesce(auth.jwt() ->> 'email', '')) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com', 'kanishkggg81@gmail.com')
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = (SELECT auth.uid())
        AND (
          role = 'admin'
          OR lower(coalesce(email, '')) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com', 'kanishkggg81@gmail.com')
        )
    );
$$;

-- 3. Sync public.gear_listings columns & listing_status constraint
ALTER TABLE public.gear_listings
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS owner_name text,
  ADD COLUMN IF NOT EXISTS owner_email text,
  ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS listing_status text NOT NULL DEFAULT 'pending_approval',
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

UPDATE public.gear_listings
SET owner_id = user_id
WHERE owner_id IS NULL AND user_id IS NOT NULL;

DO $$
DECLARE
  c_name text;
BEGIN
  FOR c_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'gear_listings'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%listing_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.gear_listings DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

UPDATE public.gear_listings
SET listing_status = 'pending_approval'
WHERE listing_status = 'pending_review' OR listing_status IS NULL;

ALTER TABLE public.gear_listings
  ALTER COLUMN listing_status SET DEFAULT 'pending_approval',
  ADD CONSTRAINT gear_listings_listing_status_check
    CHECK (listing_status IN ('pending_approval', 'approved', 'rejected'));

CREATE INDEX IF NOT EXISTS idx_gear_listings_owner_id ON public.gear_listings (owner_id);
CREATE INDEX IF NOT EXISTS idx_gear_listings_status ON public.gear_listings (listing_status);

-- 4. Anti-bypass trigger: prevent non-admins from self-approving
CREATE OR REPLACE FUNCTION public.enforce_gear_listing_approval_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.listing_status := 'pending_approval';
      NEW.reviewed_by := NULL;
      NEW.reviewed_at := NULL;
      NEW.rejection_reason := NULL;
      IF auth.uid() IS NOT NULL THEN
        NEW.owner_id := auth.uid();
        NEW.user_id := auth.uid();
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.listing_status = 'rejected' AND NEW.listing_status = 'pending_approval' THEN
        NEW.listing_status := 'pending_approval';
        NEW.reviewed_by := NULL;
        NEW.reviewed_at := NULL;
        NEW.rejection_reason := NULL;
      ELSE
        NEW.listing_status := OLD.listing_status;
        NEW.reviewed_by := OLD.reviewed_by;
        NEW.reviewed_at := OLD.reviewed_at;
        NEW.rejection_reason := OLD.rejection_reason;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_gear_listing_approval_gate ON public.gear_listings;
CREATE TRIGGER trg_enforce_gear_listing_approval_gate
  BEFORE INSERT OR UPDATE ON public.gear_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_gear_listing_approval_gate();

-- 5. Strict Row Level Security (RLS) Policies on public.gear_listings
ALTER TABLE public.gear_listings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gear_listings_anon_select ON public.gear_listings;
DROP POLICY IF EXISTS gear_listings_auth_select ON public.gear_listings;
DROP POLICY IF EXISTS gear_listings_auth_insert ON public.gear_listings;
DROP POLICY IF EXISTS gear_listings_auth_update ON public.gear_listings;
DROP POLICY IF EXISTS gear_listings_auth_delete ON public.gear_listings;

CREATE POLICY gear_listings_anon_select
  ON public.gear_listings
  FOR SELECT
  TO anon
  USING (listing_status = 'approved');

CREATE POLICY gear_listings_auth_select
  ON public.gear_listings
  FOR SELECT
  TO authenticated
  USING (
    listing_status = 'approved'
    OR owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR public.is_admin()
  );

CREATE POLICY gear_listings_auth_insert
  ON public.gear_listings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (owner_id = (SELECT auth.uid()) OR user_id = (SELECT auth.uid()))
    AND listing_status = 'pending_approval'
  );

CREATE POLICY gear_listings_auth_update
  ON public.gear_listings
  FOR UPDATE
  TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR public.is_admin()
  )
  WITH CHECK (
    public.is_admin()
    OR (
      (owner_id = (SELECT auth.uid()) OR user_id = (SELECT auth.uid()))
      AND listing_status IN ('pending_approval', 'rejected')
    )
  );

CREATE POLICY gear_listings_auth_delete
  ON public.gear_listings
  FOR DELETE
  TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR user_id = (SELECT auth.uid())
    OR public.is_admin()
  );

-- 6. In-App Admin Approval Requests Table (Admin-only RLS)
CREATE TABLE IF NOT EXISTS public.admin_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL UNIQUE REFERENCES public.gear_listings(id) ON DELETE CASCADE,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  owner_name text,
  owner_email text,
  product_title text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_requests_status ON public.admin_requests (status, created_at DESC);

ALTER TABLE public.admin_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_requests_admin_all ON public.admin_requests;
CREATE POLICY admin_requests_admin_all
  ON public.admin_requests
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Sync admin_requests automatically when a gear_listing is inserted or moderated
CREATE OR REPLACE FUNCTION public.sync_admin_request_for_gear_listing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.listing_status = 'pending_approval' THEN
    INSERT INTO public.admin_requests (
      listing_id, owner_id, owner_name, owner_email, product_title, status, resolved_at, resolved_by
    )
    VALUES (
      NEW.id, NEW.owner_id, NEW.owner_name, NEW.owner_email, NEW.title, 'pending', NULL, NULL
    )
    ON CONFLICT (listing_id) DO UPDATE SET
      owner_name = EXCLUDED.owner_name,
      owner_email = EXCLUDED.owner_email,
      product_title = EXCLUDED.product_title,
      status = 'pending',
      resolved_at = NULL,
      resolved_by = NULL;
  ELSIF NEW.listing_status IN ('approved', 'rejected') THEN
    UPDATE public.admin_requests
    SET
      status = NEW.listing_status,
      resolved_at = COALESCE(NEW.reviewed_at, now()),
      resolved_by = NEW.reviewed_by
    WHERE listing_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_admin_request_for_gear_listing ON public.gear_listings;
CREATE TRIGGER trg_sync_admin_request_for_gear_listing
  AFTER INSERT OR UPDATE OF listing_status, title ON public.gear_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_admin_request_for_gear_listing();

-- 7. Reload PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
