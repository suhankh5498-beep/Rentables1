-- Dual Admin Emails + Single-Use Email Approval Tokens

-- 1. Mark both admin emails in public.profiles and update public.is_admin()
UPDATE public.profiles
SET role = 'admin', updated_at = now()
WHERE lower(email) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com', 'kanishkggg81@gmail.com')
  AND role IS DISTINCT FROM 'admin';

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'suhankh5498@gmail.com',
      'elonmusk786k@gmail.com',
      'kanishkggg81@gmail.com'
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = (SELECT auth.uid())
        AND (
          role = 'admin'
          OR lower(coalesce(email, '')) IN (
            'suhankh5498@gmail.com',
            'elonmusk786k@gmail.com',
            'kanishkggg81@gmail.com'
          )
        )
    );
$$;

-- 2. Create public.listing_approval_tokens table (server service_role access only)
CREATE TABLE IF NOT EXISTS public.listing_approval_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.gear_listings(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  used_at timestamptz,
  decision text CHECK (decision IN ('approved', 'rejected')),
  decided_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_listing_approval_tokens_listing_id
  ON public.listing_approval_tokens (listing_id);

ALTER TABLE public.listing_approval_tokens ENABLE ROW LEVEL SECURITY;

-- Revoke direct client access; only SUPABASE_SERVICE_ROLE_KEY can access
REVOKE ALL ON public.listing_approval_tokens FROM anon, authenticated;

-- 3. Auto-invalidate unused email tokens if listing is moderated inside /admin/approvals
CREATE OR REPLACE FUNCTION public.invalidate_tokens_on_listing_moderation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.listing_status IN ('approved', 'rejected')
     AND OLD.listing_status IS DISTINCT FROM NEW.listing_status THEN
    UPDATE public.listing_approval_tokens
    SET
      used_at = COALESCE(used_at, now()),
      decision = COALESCE(decision, NEW.listing_status),
      decided_by = COALESCE(decided_by, 'admin_dashboard')
    WHERE listing_id = NEW.id
      AND used_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_invalidate_tokens_on_listing_moderation ON public.gear_listings;
CREATE TRIGGER trg_invalidate_tokens_on_listing_moderation
  AFTER UPDATE OF listing_status ON public.gear_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.invalidate_tokens_on_listing_moderation();

NOTIFY pgrst, 'reload schema';
