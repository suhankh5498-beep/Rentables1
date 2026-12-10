-- 50/50 Split Rental Payment System on public.orders & public.payment_logs

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS upfront_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS balance_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rental_days integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS rental_start_date timestamptz,
  ADD COLUMN IF NOT EXISTS rental_end_date timestamptz,
  ADD COLUMN IF NOT EXISTS rental_status text NOT NULL DEFAULT 'booked',
  ADD COLUMN IF NOT EXISTS upfront_payment_method text NOT NULL DEFAULT 'COD',
  ADD COLUMN IF NOT EXISTS upfront_payment_status text NOT NULL DEFAULT 'pending_verification',
  ADD COLUMN IF NOT EXISTS upfront_utr text,
  ADD COLUMN IF NOT EXISTS upfront_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS balance_payment_method text,
  ADD COLUMN IF NOT EXISTS balance_payment_status text NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS balance_utr text,
  ADD COLUMN IF NOT EXISTS balance_paid_at timestamptz;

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
      AND (
        pg_get_constraintdef(con.oid) ILIKE '%rental_status%'
        OR pg_get_constraintdef(con.oid) ILIKE '%upfront_payment_%'
        OR pg_get_constraintdef(con.oid) ILIKE '%balance_payment_%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_rental_status_check
    CHECK (rental_status IN ('booked', 'out_for_delivery', 'active_rental', 'return_due', 'completed', 'cancelled')),
  ADD CONSTRAINT orders_upfront_payment_method_check
    CHECK (upfront_payment_method IN ('UPI_GPAY', 'UPI_PHONEPE', 'UPI_PAYTM', 'COD')),
  ADD CONSTRAINT orders_upfront_payment_status_check
    CHECK (upfront_payment_status IN ('pending_verification', 'cod_due_at_delivery', 'paid', 'rejected')),
  ADD CONSTRAINT orders_balance_payment_method_check
    CHECK (balance_payment_method IS NULL OR balance_payment_method IN ('UPI_GPAY', 'UPI_PHONEPE', 'UPI_PAYTM', 'COD_PICKUP')),
  ADD CONSTRAINT orders_balance_payment_status_check
    CHECK (balance_payment_status IN ('unpaid', 'due_now', 'pending_verification', 'cod_due_at_pickup', 'paid', 'rejected'));

CREATE TABLE IF NOT EXISTS public.payment_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  milestone text NOT NULL CHECK (milestone IN ('upfront_50', 'balance_50')),
  method text NOT NULL,
  amount numeric NOT NULL,
  utr text,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_logs_order_id ON public.payment_logs (order_id, created_at DESC);

ALTER TABLE public.payment_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payment_logs_select_own_or_admin ON public.payment_logs;
DROP POLICY IF EXISTS payment_logs_insert_own ON public.payment_logs;

CREATE POLICY payment_logs_select_own_or_admin
  ON public.payment_logs
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY payment_logs_insert_own
  ON public.payment_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_admin());

-- Anti-bypass trigger on public.orders: non-admins cannot mark payments paid or complete orders
CREATE OR REPLACE FUNCTION public.enforce_orders_split_payment_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.upfront_paid_at := NULL;
      NEW.balance_paid_at := NULL;
      IF NEW.upfront_payment_method = 'COD' THEN
        NEW.upfront_payment_status := 'cod_due_at_delivery';
      ELSE
        NEW.upfront_payment_status := 'pending_verification';
      END IF;
      NEW.balance_payment_status := 'unpaid';
      NEW.rental_status := 'booked';
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.upfront_payment_method := OLD.upfront_payment_method;
      NEW.upfront_payment_status := OLD.upfront_payment_status;
      NEW.upfront_utr := OLD.upfront_utr;
      NEW.upfront_paid_at := OLD.upfront_paid_at;
      NEW.rental_status := OLD.rental_status;
      NEW.balance_paid_at := OLD.balance_paid_at;
      NEW.total_amount := OLD.total_amount;
      NEW.upfront_amount := OLD.upfront_amount;
      NEW.balance_amount := OLD.balance_amount;

      IF NEW.balance_payment_status NOT IN ('pending_verification', 'cod_due_at_pickup') THEN
        NEW.balance_payment_status := OLD.balance_payment_status;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_orders_split_payment_gate ON public.orders;
CREATE TRIGGER trg_enforce_orders_split_payment_gate
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_orders_split_payment_gate();

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS orders_update_own_balance_or_admin ON public.orders;
CREATE POLICY orders_update_own_balance_or_admin
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.is_admin())
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.is_admin());

NOTIFY pgrst, 'reload schema';
