-- End-to-End Delivery Location, Store Coordinates & Order Delivery Pin Persistence

-- 1. Saved User Delivery Addresses
CREATE TABLE IF NOT EXISTS public.user_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  formatted_address text NOT NULL,
  area text,
  city text NOT NULL,
  state text,
  pincode text,
  flat_details text,
  landmark text,
  delivery_note text,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_addresses_user_id
  ON public.user_addresses(user_id);

ALTER TABLE public.user_addresses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_addresses FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_addresses TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_addresses' AND policyname = 'user_addresses_select_own'
  ) THEN
    CREATE POLICY "user_addresses_select_own"
      ON public.user_addresses FOR SELECT TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_addresses' AND policyname = 'user_addresses_insert_own'
  ) THEN
    CREATE POLICY "user_addresses_insert_own"
      ON public.user_addresses FOR INSERT TO authenticated
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_addresses' AND policyname = 'user_addresses_update_own'
  ) THEN
    CREATE POLICY "user_addresses_update_own"
      ON public.user_addresses FOR UPDATE TO authenticated
      USING ((SELECT auth.uid()) = user_id)
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_addresses' AND policyname = 'user_addresses_delete_own'
  ) THEN
    CREATE POLICY "user_addresses_delete_own"
      ON public.user_addresses FOR DELETE TO authenticated
      USING ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.handle_user_address_defaults_and_ts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.is_default = true AND pg_trigger_depth() <= 1 THEN
    UPDATE public.user_addresses
    SET is_default = false, updated_at = now()
    WHERE user_id = NEW.user_id
      AND id <> NEW.id
      AND is_default = true;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_user_addresses_defaults_and_ts'
  ) THEN
    CREATE TRIGGER trg_user_addresses_defaults_and_ts
      BEFORE INSERT OR UPDATE ON public.user_addresses
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_user_address_defaults_and_ts();
  END IF;
END $$;

-- 2. Add Coordinates & Area to Merchant Stores for Hyperlocal ETA / Distance
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS area text,
  ADD COLUMN IF NOT EXISTS city text DEFAULT 'Bengaluru',
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision;

UPDATE public.stores
SET area = COALESCE(area, 'Indiranagar'),
    city = COALESCE(city, 'Bengaluru'),
    latitude = COALESCE(latitude, 12.9784),
    longitude = COALESCE(longitude, 77.6408)
WHERE slug = 'apex-audio-labs';

UPDATE public.stores
SET area = COALESCE(area, 'Koramangala'),
    city = COALESCE(city, 'Bengaluru'),
    latitude = COALESCE(latitude, 12.9352),
    longitude = COALESCE(longitude, 77.6245)
WHERE slug = 'lumina-photo-hub';

UPDATE public.stores
SET area = COALESCE(area, 'HSR Layout'),
    city = COALESCE(city, 'Bengaluru'),
    latitude = COALESCE(latitude, 12.9121),
    longitude = COALESCE(longitude, 77.6446)
WHERE slug = 'summit-outdoor-gear';

-- 3. Multi-Vendor Orders with Delivery Address & Google Maps Pin Snapshot
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_name text,
  customer_email text,
  store_id uuid REFERENCES public.stores(id) ON DELETE SET NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_amount numeric(10,2) NOT NULL DEFAULT 0,
  delivery_address jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_latitude double precision,
  delivery_longitude double precision,
  delivery_maps_url text,
  status text NOT NULL DEFAULT 'CONFIRMED',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_store_id ON public.orders(store_id);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.orders FROM PUBLIC;
GRANT SELECT, INSERT ON public.orders TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_insert_own'
  ) THEN
    CREATE POLICY "orders_insert_own"
      ON public.orders FOR INSERT TO authenticated
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'orders_select_own_or_merchant_or_admin'
  ) THEN
    CREATE POLICY "orders_select_own_or_merchant_or_admin"
      ON public.orders FOR SELECT TO authenticated
      USING (
        (SELECT auth.uid()) = user_id
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = orders.store_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;
END $$;
