-- Ajio-Inspired Checkout Columns + order_items Table for Community Gear & Split Payments

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_date text,
  ADD COLUMN IF NOT EXISTS delivery_slot text,
  ADD COLUMN IF NOT EXISTS upi_vpa text;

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
      AND rel.relname = 'orders'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%upfront_payment_method%'
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_upfront_payment_method_check
    CHECK (upfront_payment_method IN ('PHONEPE', 'GPAY', 'PAYTM', 'UPI_GPAY', 'UPI_PHONEPE', 'UPI_PAYTM', 'COD'));

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  gear_listing_id uuid REFERENCES public.gear_listings(id) ON DELETE SET NULL,
  product_id uuid,
  title text NOT NULL,
  qty integer NOT NULL DEFAULT 1,
  rental_days integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  security_deposit numeric NOT NULL DEFAULT 0,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS order_items_select_own_or_admin ON public.order_items;
DROP POLICY IF EXISTS order_items_insert_own ON public.order_items;

CREATE POLICY order_items_select_own_or_admin
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (o.user_id = (SELECT auth.uid()) OR public.is_admin())
    )
  );

CREATE POLICY order_items_insert_own
  ON public.order_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (o.user_id = (SELECT auth.uid()) OR public.is_admin())
    )
  );

NOTIFY pgrst, 'reload schema';
