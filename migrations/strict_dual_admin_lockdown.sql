-- Strict Dual-Admin Lockdown (ONLY suhankh5498@gmail.com and elonmusk786k@gmail.com)

-- 1. Tamper-proof public.is_admin() checking ONLY the 2 approved JWT emails
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) IN (
    'suhankh5498@gmail.com',
    'elonmusk786k@gmail.com'
  );
$$;

-- 2. Reset public.profiles roles strictly to the 2 approved admin emails
ALTER TABLE public.profiles
  ALTER COLUMN role SET DEFAULT 'user';

UPDATE public.profiles
SET role = CASE
  WHEN lower(coalesce(email, '')) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com') THEN 'admin'
  ELSE 'user'
END,
updated_at = now();

-- Prevent non-admins from escalating their own role in public.profiles
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF lower(coalesce(NEW.email, '')) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com') THEN
      NEW.role := 'admin';
    ELSE
      NEW.role := 'user';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_role
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_role();

-- 3. Strict anti-bypass trigger on public.gear_listings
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
      IF NEW.listing_status = 'approved'
         OR (NEW.listing_status = 'rejected' AND OLD.listing_status IS DISTINCT FROM 'rejected') THEN
        RAISE EXCEPTION 'Only authorized admins can approve or reject listings.';
      END IF;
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

-- 4. Strict RLS policies on public.gear_listings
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

NOTIFY pgrst, 'reload schema';
