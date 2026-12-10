-- Multi-Vendor Marketplace Live Inventory, Technical Specs & Audit Logs Migration
-- Idempotent PostgreSQL / Supabase Migration (multi_vendor_live_inventory)

-- 1. Tables
CREATE TABLE IF NOT EXISTS public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  store_name text NOT NULL,
  slug text NOT NULL UNIQUE,
  logo_url text,
  description text,
  verified boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  discount_price numeric(10, 2) CHECK (discount_price IS NULL OR discount_price >= 0),
  category text NOT NULL,
  brand text NOT NULL,
  stock_quantity integer NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 5,
  is_active boolean NOT NULL DEFAULT true,
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_specs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
  material text,
  dimensions text,
  weight text,
  connectivity_or_wireless_specs text,
  warranty text,
  custom_attributes jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.inventory_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  change_amount integer NOT NULL,
  previous_stock integer NOT NULL,
  new_stock integer NOT NULL,
  reason text NOT NULL,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Indexes on Foreign Keys & Query Filters
CREATE INDEX IF NOT EXISTS idx_stores_owner_id ON public.stores (owner_id);
CREATE INDEX IF NOT EXISTS idx_products_store_id ON public.products (store_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products (category);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_product_id ON public.inventory_logs (product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_store_id ON public.inventory_logs (store_id);

-- 3. Automatic updated_at Trigger for Products
CREATE OR REPLACE FUNCTION public.set_products_updated_at()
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
    SELECT 1
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'products'
      AND t.tgname = 'trg_products_updated_at'
  ) THEN
    CREATE TRIGGER trg_products_updated_at
      BEFORE UPDATE ON public.products
      FOR EACH ROW
      EXECUTE FUNCTION public.set_products_updated_at();
  END IF;
END $$;

-- 4. Grants & Row-Level Security (RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.stores, public.products, public.product_specs, public.inventory_logs TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.stores, public.products, public.product_specs, public.inventory_logs TO authenticated;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_specs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;

-- Idempotent RLS Policies
DO $$
BEGIN
  -- Stores RLS Policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'stores_anon_select') THEN
    CREATE POLICY "stores_anon_select"
      ON public.stores
      FOR SELECT
      TO anon
      USING (verified = true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'stores_auth_select') THEN
    CREATE POLICY "stores_auth_select"
      ON public.stores
      FOR SELECT
      TO authenticated
      USING (verified = true OR owner_id = (SELECT auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'stores_auth_insert') THEN
    CREATE POLICY "stores_auth_insert"
      ON public.stores
      FOR INSERT
      TO authenticated
      WITH CHECK (owner_id = (SELECT auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'stores_auth_update') THEN
    CREATE POLICY "stores_auth_update"
      ON public.stores
      FOR UPDATE
      TO authenticated
      USING (owner_id = (SELECT auth.uid()))
      WITH CHECK (owner_id = (SELECT auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'stores_auth_delete') THEN
    CREATE POLICY "stores_auth_delete"
      ON public.stores
      FOR DELETE
      TO authenticated
      USING (owner_id = (SELECT auth.uid()));
  END IF;

  -- Products RLS Policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_anon_select') THEN
    CREATE POLICY "products_anon_select"
      ON public.products
      FOR SELECT
      TO anon
      USING (is_active = true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_auth_select') THEN
    CREATE POLICY "products_auth_select"
      ON public.products
      FOR SELECT
      TO authenticated
      USING (
        is_active = true
        OR EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_auth_insert') THEN
    CREATE POLICY "products_auth_insert"
      ON public.products
      FOR INSERT
      TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_auth_update') THEN
    CREATE POLICY "products_auth_update"
      ON public.products
      FOR UPDATE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_auth_delete') THEN
    CREATE POLICY "products_auth_delete"
      ON public.products
      FOR DELETE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  -- Product Specs RLS Policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_specs' AND policyname = 'product_specs_anon_select') THEN
    CREATE POLICY "product_specs_anon_select"
      ON public.product_specs
      FOR SELECT
      TO anon
      USING (
        EXISTS (
          SELECT 1 FROM public.products p
          WHERE p.id = product_id AND p.is_active = true
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_specs' AND policyname = 'product_specs_auth_select') THEN
    CREATE POLICY "product_specs_auth_select"
      ON public.product_specs
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.products p
          JOIN public.stores s ON s.id = p.store_id
          WHERE p.id = product_id
            AND (p.is_active = true OR s.owner_id = (SELECT auth.uid()))
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_specs' AND policyname = 'product_specs_auth_insert') THEN
    CREATE POLICY "product_specs_auth_insert"
      ON public.product_specs
      FOR INSERT
      TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.products p
          JOIN public.stores s ON s.id = p.store_id
          WHERE p.id = product_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_specs' AND policyname = 'product_specs_auth_update') THEN
    CREATE POLICY "product_specs_auth_update"
      ON public.product_specs
      FOR UPDATE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.products p
          JOIN public.stores s ON s.id = p.store_id
          WHERE p.id = product_id AND s.owner_id = (SELECT auth.uid())
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.products p
          JOIN public.stores s ON s.id = p.store_id
          WHERE p.id = product_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'product_specs' AND policyname = 'product_specs_auth_delete') THEN
    CREATE POLICY "product_specs_auth_delete"
      ON public.product_specs
      FOR DELETE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.products p
          JOIN public.stores s ON s.id = p.store_id
          WHERE p.id = product_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  -- Inventory Logs RLS Policies
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'inventory_logs' AND policyname = 'inventory_logs_anon_select') THEN
    CREATE POLICY "inventory_logs_anon_select"
      ON public.inventory_logs
      FOR SELECT
      TO anon
      USING (
        EXISTS (
          SELECT 1 FROM public.products p
          WHERE p.id = product_id AND p.is_active = true
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'inventory_logs' AND policyname = 'inventory_logs_auth_select') THEN
    CREATE POLICY "inventory_logs_auth_select"
      ON public.inventory_logs
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.products p
          JOIN public.stores s ON s.id = p.store_id
          WHERE p.id = product_id
            AND (p.is_active = true OR s.owner_id = (SELECT auth.uid()))
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'inventory_logs' AND policyname = 'inventory_logs_auth_insert') THEN
    CREATE POLICY "inventory_logs_auth_insert"
      ON public.inventory_logs
      FOR INSERT
      TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = inventory_logs.store_id AND s.owner_id = (SELECT auth.uid())
        )
        AND EXISTS (
          SELECT 1 FROM public.products p
          WHERE p.id = inventory_logs.product_id AND p.store_id = inventory_logs.store_id
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'inventory_logs' AND policyname = 'inventory_logs_auth_update') THEN
    CREATE POLICY "inventory_logs_auth_update"
      ON public.inventory_logs
      FOR UPDATE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'inventory_logs' AND policyname = 'inventory_logs_auth_delete') THEN
    CREATE POLICY "inventory_logs_auth_delete"
      ON public.inventory_logs
      FOR DELETE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.stores s
          WHERE s.id = store_id AND s.owner_id = (SELECT auth.uid())
        )
      );
  END IF;
END $$;

-- 5. Safe Atomic Stock Decrement RPC for Consumer Checkout
CREATE OR REPLACE FUNCTION public.decrement_product_stock(
  p_product_id uuid,
  p_qty integer,
  p_reason text DEFAULT 'Consumer Order'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store_id uuid;
  v_prev_stock integer;
  v_new_stock integer;
  v_is_active boolean;
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be a positive integer';
  END IF;

  SELECT store_id, stock_quantity, is_active
  INTO v_store_id, v_prev_stock, v_is_active
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND OR v_is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Product not found or inactive';
  END IF;

  IF v_prev_stock < p_qty THEN
    RAISE EXCEPTION 'Insufficient stock: requested %, available %', p_qty, v_prev_stock;
  END IF;

  v_new_stock := v_prev_stock - p_qty;

  UPDATE public.products
  SET stock_quantity = v_new_stock,
      updated_at = now()
  WHERE id = p_product_id;

  INSERT INTO public.inventory_logs (
    product_id,
    store_id,
    change_amount,
    previous_stock,
    new_stock,
    reason,
    actor_id
  ) VALUES (
    p_product_id,
    v_store_id,
    -p_qty,
    v_prev_stock,
    v_new_stock,
    COALESCE(NULLIF(btrim(p_reason), ''), 'Consumer Order'),
    auth.uid()
  );

  RETURN v_new_stock;
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_product_stock(uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.decrement_product_stock(uuid, integer, text) TO anon, authenticated;

-- 6. Enable Supabase Realtime on public.products
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'products'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
END $$;

-- 7. Seed Multi-Vendor Sample Data (Idempotent)
INSERT INTO public.stores (store_name, slug, logo_url, description, verified)
VALUES
  (
    'Apex Audio Labs',
    'apex-audio-labs',
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="%2314505C"/><path d="M18 40V26a14 14 0 0 1 28 0v14" fill="none" stroke="%238CD843" stroke-width="5" stroke-linecap="round"/><rect x="14" y="34" width="8" height="14" rx="4" fill="%23FAF5EC"/><rect x="42" y="34" width="8" height="14" rx="4" fill="%23FAF5EC"/></svg>',
    'Studio-grade acoustic engineering, planar magnetic headphones, broadcast microphones, and precision input gear.',
    true
  ),
  (
    'Summit Outdoor Gear',
    'summit-outdoor-gear',
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="%231E2A2F"/><path d="M10 48L26 20l10 16 6-9 12 21H10z" fill="%238CD843"/><path d="M26 20l6 10-6 4-6-4 6-10z" fill="%23FAF5EC"/></svg>',
    'Alpine-tested expedition shelters, ruggedized field tools, and off-grid utility kits built for demanding terrain.',
    true
  ),
  (
    'Lumina Photo Hub',
    'lumina-photo-hub',
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="%2326353B"/><circle cx="32" cy="32" r="16" fill="none" stroke="%23F2B134" stroke-width="5"/><circle cx="32" cy="32" r="7" fill="%23FAF5EC"/></svg>',
    'Cinema mirrorless bodies, fast prime optics, and stabilized aerial imaging systems for creators and studios.',
    true
  )
ON CONFLICT (slug) DO NOTHING;

-- Seed 8 Products across Audio, Gaming, Cameras, Electronics, Camping, Tools
INSERT INTO public.products (
  store_id, title, slug, description, price, discount_price, category, brand, stock_quantity, low_stock_threshold, is_active, images
)
VALUES
  (
    (SELECT id FROM public.stores WHERE slug = 'apex-audio-labs'),
    'Apex Planar Studio MK3 Headphones',
    'apex-planar-mk3-headphones',
    'Open-back 106mm planar magnetic reference headphones tuned for mastering, spatial mixing, and critical listening.',
    349.00,
    299.00,
    'Audio',
    'Apex Acoustics',
    14,
    5,
    true,
    '["https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80","https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80"]'::jsonb
  ),
  (
    (SELECT id FROM public.stores WHERE slug = 'apex-audio-labs'),
    'Apex Pulse Dual-Capsule Broadcast Mic',
    'apex-pulse-usb-c-dac-mic',
    'Hybrid XLR and 32-bit/192kHz USB-C studio condenser microphone with built-in zero-latency headphone DAC.',
    189.00,
    NULL,
    'Audio',
    'Apex Acoustics',
    2,
    5,
    true,
    '["https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=900&q=80"]'::jsonb
  ),
  (
    (SELECT id FROM public.stores WHERE slug = 'apex-audio-labs'),
    'KeyForge Tactile Pro 75% Hall-Effect Keyboard',
    'apex-tactile-pro-75-keyboard',
    'CNC aluminum gasket-mounted gaming keyboard with adjustable magnetic switches and 8000Hz polling.',
    219.00,
    179.00,
    'Gaming',
    'KeyForge',
    25,
    5,
    true,
    '["https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80","https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=900&q=80"]'::jsonb
  ),
  (
    (SELECT id FROM public.stores WHERE slug = 'lumina-photo-hub'),
    'Lumina X9 Full-Frame Mirrorless Camera',
    'lumina-x9-full-frame-mirrorless',
    '45.7MP stacked BSI sensor body featuring 8-stop IBIS, dual CFexpress slots, and internal 8K RAW capture.',
    1899.00,
    1749.00,
    'Cameras',
    'Lumina Optics',
    2,
    4,
    true,
    '["https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80"]'::jsonb
  ),
  (
    (SELECT id FROM public.stores WHERE slug = 'lumina-photo-hub'),
    'Lumina Cine Prime 35mm T1.5 Lens',
    'lumina-cine-prime-35mm-t15',
    'All-metal manual cinema prime lens with 270-degree focus throw, de-clicked iris, and matched color science.',
    649.00,
    NULL,
    'Cameras',
    'Lumina Optics',
    0,
    3,
    true,
    '["https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=900&q=80"]'::jsonb
  ),
  (
    (SELECT id FROM public.stores WHERE slug = 'lumina-photo-hub'),
    'AeroVantage 4K 3-Axis Cinema Drone',
    'lumina-aero-4k-gimbal-drone',
    'Foldable 4K/120fps ProRes aerial platform with omnidirectional obstacle sensing and 42-minute flight battery.',
    899.00,
    799.00,
    'Electronics',
    'AeroVantage',
    14,
    5,
    true,
    '["https://images.unsplash.com/photo-1507582020474-9a35b7d455d9?auto=format&fit=crop&w=900&q=80"]'::jsonb
  ),
  (
    (SELECT id FROM public.stores WHERE slug = 'summit-outdoor-gear'),
    'Summit Alpine Ultralight 2P Expedition Tent',
    'summit-alpine-ultralight-tent-2p',
    '4-season ripstop silnylon shelter with DAC Featherlite poles, dual vestibules, and 3000mm hydrostatic floor.',
    429.00,
    379.00,
    'Camping',
    'Summit Alpine',
    14,
    5,
    true,
    '["https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=900&q=80"]'::jsonb
  ),
  (
    (SELECT id FROM public.stores WHERE slug = 'summit-outdoor-gear'),
    'VoltCraft Brushless 20V Hammer Drill Kit',
    'summit-torque-brushless-driver-kit',
    'High-torque 135 Nm brushless hammer driver with two 5.0Ah lithium packs, rapid charger, and hardened bit case.',
    279.00,
    249.00,
    'Tools',
    'VoltCraft',
    25,
    5,
    true,
    '["https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=900&q=80"]'::jsonb
  )
ON CONFLICT (slug) DO NOTHING;

-- Seed Complete Technical Specs for Every Product
INSERT INTO public.product_specs (
  product_id, material, dimensions, weight, connectivity_or_wireless_specs, warranty, custom_attributes
)
VALUES
  (
    (SELECT id FROM public.products WHERE slug = 'apex-planar-mk3-headphones'),
    'Anodized Magnesium Frame & Lambskin Pads',
    '210 x 175 x 98 mm',
    '385 g',
    'Dual 3.5mm TRS Balanced + 4.4mm Pentaconn Cable (Wired)',
    '3-Year Studio Care Warranty',
    '{"driver_type":"106mm Planar Magnetic","impedance":"32 Ohms","frequency_response":"10 Hz - 50 kHz","sensitivity":"98 dB/mW"}'::jsonb
  ),
  (
    (SELECT id FROM public.products WHERE slug = 'apex-pulse-usb-c-dac-mic'),
    'CNC Die-Cast Zinc Chassis & Acoustic Mesh',
    '162 x 56 x 56 mm',
    '540 g',
    '3-Pin Balanced XLR + USB-C 2.0 (32-bit / 192 kHz)',
    '2-Year Manufacturer Warranty',
    '{"polar_pattern":"Cardioid / Omnidirectional","max_spl":"136 dB","phantom_power":"48V (XLR Mode)","built_in_dsp":"Hardware High-Pass + Limiter"}'::jsonb
  ),
  (
    (SELECT id FROM public.products WHERE slug = 'apex-tactile-pro-75-keyboard'),
    '6063 CNC Aluminum Top/Bottom & PBT Keycaps',
    '322 x 136 x 31 mm',
    '1,320 g',
    'Tri-Mode: 2.4 GHz Low-Latency Dongle, Bluetooth 5.3, USB-C Wired',
    '2-Year Switch & PCB Warranty',
    '{"layout":"75% (82 Keys + Rotary Knob)","actuation_range":"0.1 mm - 4.0 mm Adjustable","polling_rate":"8000 Hz Wired / 4000 Hz Wireless","battery":"5000 mAh Li-Po"}'::jsonb
  ),
  (
    (SELECT id FROM public.products WHERE slug = 'lumina-x9-full-frame-mirrorless'),
    'Weather-Sealed Magnesium Alloy Monocoque',
    '139 x 98 x 78 mm',
    '740 g (Body Only)',
    'Wi-Fi 6E, Bluetooth 5.2, Full-Size HDMI 2.1, USB-C 10Gbps',
    '2-Year Pro Sensor & Shutter Warranty',
    '{"sensor":"45.7MP Full-Frame Stacked CMOS","stabilization":"8.0-Stop 5-Axis IBIS","video":"8K/30p & 4K/120p 10-Bit 4:2:2","media_slots":"Dual CFexpress Type B / SD UHS-II"}'::jsonb
  ),
  (
    (SELECT id FROM public.products WHERE slug = 'lumina-cine-prime-35mm-t15'),
    'Hard-Anodized Aircraft Aluminum Barrel',
    '85 x 80 mm (Front Diameter 80 mm)',
    '680 g',
    'Passive E/RF/PL Interchangeable Mount (Zero Electronic Contacts)',
    '5-Year Optical Alignment Warranty',
    '{"aperture_range":"T1.5 - T16 (11-Blade Iris)","focus_throw":"270 Degrees Geared 0.8 MOD","min_focus_distance":"0.28 m","filter_thread":"77 mm"}'::jsonb
  ),
  (
    (SELECT id FROM public.products WHERE slug = 'lumina-aero-4k-gimbal-drone'),
    'Carbon-Reinforced Polymer Arms & Magnesium Gimbal',
    '221 x 96 x 90 mm (Folded)',
    '720 g',
    'OcuSync Tri-Band 15km Video Link + Wi-Fi 6 QuickTransfer',
    '1-Year FlyAway & Gimbal Coverage',
    '{"camera_sensor":"1-inch CMOS 20MP","video_codec":"4K/120fps Apple ProRes 422","flight_time":"42 Minutes","wind_resistance":"12 m/s (Level 6)"}'::jsonb
  ),
  (
    (SELECT id FROM public.products WHERE slug = 'summit-alpine-ultralight-tent-2p'),
    '20D Ripstop Silnylon + DAC Featherlite NSL Poles',
    '220 x 135 x 108 cm (Pitched)',
    '1,480 g (Trail Weight)',
    'Non-Electronic Expedition Shelter (Reflective Guyline System)',
    'Lifetime Seam & Pole Warranty',
    '{"capacity":"2 Person","season_rating":"4-Season Alpine","waterproof_rating":"3000 mm Floor / 2000 mm Fly","packed_size":"43 x 15 cm"}'::jsonb
  ),
  (
    (SELECT id FROM public.products WHERE slug = 'summit-torque-brushless-driver-kit'),
    'Glass-Filled Nylon Housing & All-Metal 13mm Chuck',
    '198 x 78 x 235 mm',
    '1,850 g (With 5.0Ah Pack)',
    'Bluetooth Tool-Connect Telemetry (Torque & Lockout)',
    '5-Year Brushless Tool / 3-Year Battery Warranty',
    '{"max_torque":"135 Nm","no_load_rpm":"0-550 / 0-2,100 RPM","clutch_settings":"22 + Drill + Hammer","batteries_included":"2x 20V 5.0Ah Li-Ion"}'::jsonb
  )
ON CONFLICT (product_id) DO NOTHING;

-- Seed Initial Inventory Audit Logs (Idempotent)
INSERT INTO public.inventory_logs (
  product_id, store_id, change_amount, previous_stock, new_stock, reason, actor_id
)
SELECT
  p.id,
  p.store_id,
  p.stock_quantity,
  0,
  p.stock_quantity,
  'Initial Merchant Stocking',
  NULL
FROM public.products p
WHERE p.slug IN (
  'apex-planar-mk3-headphones',
  'apex-pulse-usb-c-dac-mic',
  'apex-tactile-pro-75-keyboard',
  'lumina-x9-full-frame-mirrorless',
  'lumina-cine-prime-35mm-t15',
  'lumina-aero-4k-gimbal-drone',
  'summit-alpine-ultralight-tent-2p',
  'summit-torque-brushless-driver-kit'
)
AND NOT EXISTS (
  SELECT 1
  FROM public.inventory_logs l
  WHERE l.product_id = p.id
    AND l.reason = 'Initial Merchant Stocking'
);
