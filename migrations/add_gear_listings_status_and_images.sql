-- Add owner_id, images array (1-4 photos), and listing_status (pending_review / approved / rejected) to public.gear_listings

ALTER TABLE public.gear_listings
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS listing_status text NOT NULL DEFAULT 'pending_review';

UPDATE public.gear_listings
SET owner_id = user_id
WHERE owner_id IS NULL;

UPDATE public.gear_listings
SET images = jsonb_build_array(image_url)
WHERE (images IS NULL OR images = '[]'::jsonb)
  AND image_url IS NOT NULL
  AND image_url <> '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'gear_listings_status_check' AND conrelid = 'public.gear_listings'::regclass
  ) THEN
    ALTER TABLE public.gear_listings
      ADD CONSTRAINT gear_listings_status_check
      CHECK (listing_status IN ('pending_review', 'approved', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_gear_listings_owner_id ON public.gear_listings(owner_id);
CREATE INDEX IF NOT EXISTS idx_gear_listings_status ON public.gear_listings(listing_status);

ALTER POLICY "gear_listings_anon_select"
  ON public.gear_listings
  USING (is_active = true AND listing_status = 'approved');

ALTER POLICY "gear_listings_auth_select"
  ON public.gear_listings
  USING (
    (is_active = true AND listing_status = 'approved')
    OR (SELECT auth.uid()) = user_id
    OR (SELECT auth.uid()) = owner_id
    OR public.is_admin()
  );

ALTER POLICY "gear_listings_auth_insert"
  ON public.gear_listings
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND ((SELECT auth.uid()) = owner_id OR owner_id IS NULL)
  );

ALTER POLICY "gear_listings_auth_update"
  ON public.gear_listings
  USING ((SELECT auth.uid()) = user_id OR (SELECT auth.uid()) = owner_id OR public.is_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR (SELECT auth.uid()) = owner_id OR public.is_admin());

ALTER POLICY "gear_listings_auth_delete"
  ON public.gear_listings
  USING ((SELECT auth.uid()) = user_id OR (SELECT auth.uid()) = owner_id OR public.is_admin());
