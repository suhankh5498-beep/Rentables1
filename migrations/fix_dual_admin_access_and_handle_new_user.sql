-- Fix Missing Admin Approval Notifications & Access for elonmusk786k@gmail.com

-- 1. Unify public.is_admin() (case-insensitive, both admin emails)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(trim(coalesce(auth.jwt() ->> 'email', ''))) IN (
    'suhankh5498@gmail.com',
    'elonmusk786k@gmail.com'
  );
$$;

-- 2. Sync handle_new_user() trigger so future logins/signups for both emails get role = 'admin'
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
    WHEN lower(trim(COALESCE(NEW.email, ''))) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com') THEN 'admin'
    ELSE 'user'
  END;

  INSERT INTO public.profiles (id, full_name, email, avatar_url, role)
  VALUES (NEW.id, resolved_name, NEW.email, resolved_avatar, resolved_role)
  ON CONFLICT (id) DO UPDATE
    SET full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        email = COALESCE(EXCLUDED.email, public.profiles.email),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        role = CASE
          WHEN lower(trim(COALESCE(EXCLUDED.email, ''))) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com') THEN 'admin'
          ELSE 'user'
        END,
        updated_at = now();

  RETURN NEW;
END;
$$;

-- 3. Update existing public.profiles rows right now
UPDATE public.profiles
SET role = CASE
  WHEN lower(trim(coalesce(email, ''))) IN ('suhankh5498@gmail.com', 'elonmusk786k@gmail.com') THEN 'admin'
  ELSE 'user'
END,
updated_at = now();

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
