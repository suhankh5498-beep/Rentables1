-- Customer Service & Support Tickets Table
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  email text NOT NULL,
  topic text NOT NULL DEFAULT 'Other',
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON public.support_tickets (user_id, created_at DESC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_tickets_anon_insert ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_auth_insert ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_auth_select ON public.support_tickets;

CREATE POLICY support_tickets_anon_insert
  ON public.support_tickets
  FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL);

CREATE POLICY support_tickets_auth_insert
  ON public.support_tickets
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = (SELECT auth.uid()));

CREATE POLICY support_tickets_auth_select
  ON public.support_tickets
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_admin()
  );

NOTIFY pgrst, 'reload schema';
