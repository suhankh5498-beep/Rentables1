-- ==============================================================================
-- RENTABLES — AADHAAR & MOBILE OTP KYC VERIFICATION MIGRATION (NON-DESTRUCTIVE)
-- ==============================================================================
-- Run this in Supabase SQL Editor:
-- https://supabase.com/dashboard/project/arruzxjnrfcnyhvneway/sql/new
-- ==============================================================================

-- 1. Extend public.profiles with privacy-compliant KYC columns (never store raw Aadhaar!)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (kyc_status IN ('unverified', 'pending', 'verified', 'failed')),
  ADD COLUMN IF NOT EXISTS kyc_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS aadhaar_last4 TEXT,
  ADD COLUMN IF NOT EXISTS aadhaar_hash TEXT,
  ADD COLUMN IF NOT EXISTS kyc_mobile_masked TEXT,
  ADD COLUMN IF NOT EXISTS kyc_reference_id TEXT,
  ADD COLUMN IF NOT EXISTS kyc_consent_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_profiles_kyc_status ON public.profiles (kyc_status);
CREATE INDEX IF NOT EXISTS idx_profiles_aadhaar_hash ON public.profiles (aadhaar_hash);

-- 2. Prevent direct client-side tampering with kyc_status = 'verified' via PostgREST
CREATE OR REPLACE FUNCTION public.prevent_client_kyc_tamper()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF (current_setting('role', true) IS DISTINCT FROM 'service_role') THEN
    IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status
       OR NEW.kyc_verified_at IS DISTINCT FROM OLD.kyc_verified_at
       OR NEW.aadhaar_last4 IS DISTINCT FROM OLD.aadhaar_last4
       OR NEW.aadhaar_hash IS DISTINCT FROM OLD.aadhaar_hash
       OR NEW.kyc_reference_id IS DISTINCT FROM OLD.kyc_reference_id THEN
      RAISE EXCEPTION 'KYC status can only be updated by the verified backend service.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_client_kyc_tamper ON public.profiles;
CREATE TRIGGER trg_prevent_client_kyc_tamper
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_client_kyc_tamper();

-- 3. Dedicated OTP verification sessions table (hashed OTP only, never plaintext)
CREATE TABLE IF NOT EXISTS public.kyc_otp_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  otp_hash TEXT NOT NULL,
  otp_salt TEXT NOT NULL,
  aadhaar_last4 TEXT NOT NULL,
  aadhaar_hash TEXT NOT NULL,
  mobile_masked TEXT NOT NULL,
  provider_mode TEXT NOT NULL DEFAULT 'sandbox',
  provider_ref_id TEXT,
  consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts INTEGER NOT NULL DEFAULT 0,
  resend_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kyc_otp_sessions_user_id ON public.kyc_otp_sessions (user_id, created_at DESC);

-- Enable RLS and block all direct client access to OTP hashes
ALTER TABLE public.kyc_otp_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No direct client access to kyc_otp_sessions" ON public.kyc_otp_sessions;
CREATE POLICY "No direct client access to kyc_otp_sessions"
  ON public.kyc_otp_sessions
  FOR ALL
  USING (false)
  WITH CHECK (false);
