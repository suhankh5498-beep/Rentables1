-- Real User-Uploaded Gear Listings + Supabase Storage Bucket (`gear-images`)

CREATE TABLE IF NOT EXISTS public.gear_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_name text,
  title text NOT NULL,
  category text NOT NULL,
  price_per_day numeric(10,2) NOT NULL CHECK (price_per_day > 0),
  security_deposit numeric(10,2) NOT NULL DEFAULT 0 CHECK (security_deposit >= 0),
  condition text NOT NULL DEFAULT 'Like New' CHECK (condition IN ('Like New', 'Good', 'Well Used')),
  description text,
  pickup_location text NOT NULL,
  pickup_latitude double precision,
  pickup_longitude double precision,
  image_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gear_listings_user_id ON public.gear_listings(user_id);
CREATE INDEX IF NOT EXISTS idx_gear_listings_category ON public.gear_listings(category);

ALTER TABLE public.gear_listings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.gear_listings FROM PUBLIC;
GRANT SELECT ON public.gear_listings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.gear_listings TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gear_listings' AND policyname = 'gear_listings_anon_select'
  ) THEN
    CREATE POLICY "gear_listings_anon_select"
      ON public.gear_listings FOR SELECT TO anon
      USING (is_active = true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gear_listings' AND policyname = 'gear_listings_auth_select'
  ) THEN
    CREATE POLICY "gear_listings_auth_select"
      ON public.gear_listings FOR SELECT TO authenticated
      USING (is_active = true OR (SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gear_listings' AND policyname = 'gear_listings_auth_insert'
  ) THEN
    CREATE POLICY "gear_listings_auth_insert"
      ON public.gear_listings FOR INSERT TO authenticated
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gear_listings' AND policyname = 'gear_listings_auth_update'
  ) THEN
    CREATE POLICY "gear_listings_auth_update"
      ON public.gear_listings FOR UPDATE TO authenticated
      USING ((SELECT auth.uid()) = user_id)
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'gear_listings' AND policyname = 'gear_listings_auth_delete'
  ) THEN
    CREATE POLICY "gear_listings_auth_delete"
      ON public.gear_listings FOR DELETE TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_gear_listings_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_gear_listings_updated_at'
  ) THEN
    CREATE TRIGGER trg_gear_listings_updated_at
      BEFORE UPDATE ON public.gear_listings
      FOR EACH ROW
      EXECUTE FUNCTION public.set_gear_listings_updated_at();
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'gear_listings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.gear_listings;
  END IF;
END $$;

-- Storage bucket for gear photos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'gear-images',
  'gear-images',
  true,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'gear_images_public_read'
  ) THEN
    CREATE POLICY "gear_images_public_read"
      ON storage.objects FOR SELECT TO public
      USING (bucket_id = 'gear-images');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'gear_images_auth_insert'
  ) THEN
    CREATE POLICY "gear_images_auth_insert"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'gear-images'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'gear_images_auth_delete'
  ) THEN
    CREATE POLICY "gear_images_auth_delete"
      ON storage.objects FOR DELETE TO authenticated
      USING (
        bucket_id = 'gear-images'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
      );
  END IF;
END $$;
