-- Role-Based Access Control (Admin vs Standard User) on public.profiles
-- Designated Admin Email: suhankh5498@gmail.com

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_role_check' AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check CHECK (role IN ('admin', 'user'));
  END IF;
END $$;

-- Backfill designated admin account if already registered
UPDATE public.profiles
SET role = 'admin', updated_at = now()
WHERE lower(email) = 'suhankh5498@gmail.com' AND role <> 'admin';

-- Helper to verify current authenticated user's admin role cleanly inside RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND (role = 'admin' OR lower(email) = 'suhankh5498@gmail.com')
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Prevent standard users from escalating their own role via UPDATE
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT public.is_admin() AND current_user NOT IN ('postgres', 'supabase_admin') THEN
      RAISE EXCEPTION 'Only administrators may change user roles.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_role_escalation() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_profiles_prevent_role_escalation'
  ) THEN
    CREATE TRIGGER trg_profiles_prevent_role_escalation
      BEFORE UPDATE ON public.profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_role_escalation();
  END IF;
END $$;

-- Update signup/OAuth trigger so suhankh5498@gmail.com is auto-assigned 'admin' and everyone else 'user'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resolved_name text;
  resolved_avatar text;
  resolved_role text;
BEGIN
  resolved_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    split_part(COALESCE(NEW.email, ''), '@', 1)
  );
  resolved_avatar := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'picture'), '')
  );
  resolved_role := CASE
    WHEN lower(COALESCE(NEW.email, '')) = 'suhankh5498@gmail.com' THEN 'admin'
    ELSE 'user'
  END;

  INSERT INTO public.profiles (id, full_name, email, avatar_url, role)
  VALUES (NEW.id, resolved_name, NEW.email, resolved_avatar, resolved_role)
  ON CONFLICT (id) DO UPDATE
    SET full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        email = COALESCE(EXCLUDED.email, public.profiles.email),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        role = CASE
          WHEN lower(COALESCE(EXCLUDED.email, '')) = 'suhankh5498@gmail.com' THEN 'admin'
          ELSE public.profiles.role
        END,
        updated_at = now();

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Allow Admin (suhankh5498@gmail.com) to read/manage all profiles and multi-vendor stores/products
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'profiles_admin_select_all'
  ) THEN
    CREATE POLICY "profiles_admin_select_all"
      ON public.profiles
      FOR SELECT
      TO authenticated
      USING (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'stores' AND policyname = 'stores_admin_manage_all'
  ) THEN
    CREATE POLICY "stores_admin_manage_all"
      ON public.stores
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_admin_manage_all'
  ) THEN
    CREATE POLICY "products_admin_manage_all"
      ON public.products
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'product_specs' AND policyname = 'product_specs_admin_manage_all'
  ) THEN
    CREATE POLICY "product_specs_admin_manage_all"
      ON public.product_specs
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'inventory_logs' AND policyname = 'inventory_logs_admin_manage_all'
  ) THEN
    CREATE POLICY "inventory_logs_admin_manage_all"
      ON public.inventory_logs
      FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;
