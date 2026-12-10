import crypto from 'crypto';
import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { hasServiceRoleKey, supabaseAdmin } from '../config/supabaseAdmin.js';
import {
  normalizeAadhaar,
  normalizeIndianMobile,
  isValidVerhoeff,
  isValidIndianMobile,
  maskAadhaarFromLast4,
  maskIndianMobile,
  hashAadhaarOneWay
} from '../utils/kycValidation.js';
import { dispatchKycOtp, verifyKycOtpWithProvider } from '../services/kycProvider.js';

const router = Router();

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_REQUESTS_PER_WINDOW = 3;
const MAX_VERIFY_ATTEMPTS = 5;

// In-memory fallback stores for sandbox testing when SUPABASE_SERVICE_ROLE_KEY
// or supabase_kyc_migration.sql is not yet applied locally.
// Never stores raw Aadhaar numbers or plaintext OTPs.
const memorySessions = new Map(); // sessionId -> sessionRow
const memoryUserRateLog = new Map(); // userId -> number[] timestamps
const memoryUserStatus = new Map(); // userId -> { status, verified_at, masked_aadhaar, masked_mobile, reference_id }

function pruneRateTimestamps(userId) {
  const now = Date.now();
  const list = memoryUserRateLog.get(userId) || [];
  const active = list.filter((ts) => now - ts < RATE_WINDOW_MS);
  memoryUserRateLog.set(userId, active);
  return active;
}

async function checkRateLimits(userId) {
  const now = Date.now();

  if (hasServiceRoleKey) {
    const windowIso = new Date(now - RATE_WINDOW_MS).toISOString();
    const { data, error } = await supabaseAdmin
      .from('kyc_otp_sessions')
      .select('id, created_at')
      .eq('user_id', userId)
      .gte('created_at', windowIso)
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      if (data.length > 0) {
        const latestMs = new Date(data[0].created_at).getTime();
        const elapsed = now - latestMs;
        if (elapsed < RESEND_COOLDOWN_MS) {
          const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
          const err = new Error(`Please wait ${waitSec}s before requesting another OTP.`);
          err.status = 429;
          err.retryAfterSeconds = waitSec;
          throw err;
        }
      }
      if (data.length >= MAX_REQUESTS_PER_WINDOW) {
        const err = new Error(
          'Maximum 3 OTP requests per 15 minutes reached. Please try again later.'
        );
        err.status = 429;
        throw err;
      }
      return;
    }
  }

  // Fallback in-memory rate check
  const recent = pruneRateTimestamps(userId);
  if (recent.length > 0) {
    const latestMs = recent[recent.length - 1];
    const elapsed = now - latestMs;
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      const err = new Error(`Please wait ${waitSec}s before requesting another OTP.`);
      err.status = 429;
      err.retryAfterSeconds = waitSec;
      throw err;
    }
  }
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    const err = new Error(
      'Maximum 3 OTP requests per 15 minutes reached. Please try again later.'
    );
    err.status = 429;
    throw err;
  }
}

async function saveOtpSession(sessionRow) {
  if (hasServiceRoleKey) {
    const { data, error } = await supabaseAdmin
      .from('kyc_otp_sessions')
      .insert(sessionRow)
      .select('*')
      .single();

    if (!error && data) {
      return { storedIn: 'supabase', session: data };
    }
  }

  memorySessions.set(sessionRow.id, sessionRow);
  const recent = pruneRateTimestamps(sessionRow.user_id);
  recent.push(Date.now());
  memoryUserRateLog.set(sessionRow.user_id, recent);
  return { storedIn: 'memory', session: sessionRow };
}

async function loadOtpSession(sessionId, userId) {
  if (hasServiceRoleKey) {
    const { data, error } = await supabaseAdmin
      .from('kyc_otp_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!error && data) {
      return { storedIn: 'supabase', session: data };
    }
  }

  const mem = memorySessions.get(sessionId);
  if (mem && mem.user_id === userId) {
    return { storedIn: 'memory', session: mem };
  }
  return { storedIn: null, session: null };
}

async function updateOtpSession(storedIn, sessionId, patch) {
  if (storedIn === 'supabase' && hasServiceRoleKey) {
    await supabaseAdmin.from('kyc_otp_sessions').update(patch).eq('id', sessionId);
  }
  const mem = memorySessions.get(sessionId);
  if (mem) {
    memorySessions.set(sessionId, { ...mem, ...patch });
  }
}

router.post('/initiate', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const rawAadhaar = req.body?.aadhaar;
    const rawMobile = req.body?.mobile;
    const consent = req.body?.consent === true;

    const aadhaar = normalizeAadhaar(rawAadhaar);
    const mobile = normalizeIndianMobile(rawMobile);

    if (!isValidVerhoeff(aadhaar)) {
      return res.status(400).json({
        error: 'Invalid 12-digit Aadhaar number. Please check the digits and try again.'
      });
    }

    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({
        error: 'Invalid 10-digit Indian mobile number. Must start with 6, 7, 8, or 9.'
      });
    }

    if (!consent) {
      return res.status(400).json({
        error: 'Explicit consent is required to initiate Aadhaar OTP verification.'
      });
    }

    await checkRateLimits(userId);

    const aadhaarLast4 = aadhaar.slice(-4);
    const aadhaarHash = hashAadhaarOneWay(aadhaar);
    const maskedMobile = maskIndianMobile(mobile);
    const maskedAadhaar = maskAadhaarFromLast4(aadhaarLast4);

    const dispatchResult = await dispatchKycOtp({
      aadhaar,
      mobile,
      userId,
      maskedMobile
    });

    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_MS);
    const sessionId = crypto.randomUUID();

    const sessionRow = {
      id: sessionId,
      user_id: userId,
      otp_hash: dispatchResult.otpHash,
      otp_salt: dispatchResult.otpSalt,
      aadhaar_last4: aadhaarLast4,
      aadhaar_hash: aadhaarHash,
      mobile_masked: maskedMobile,
      provider_mode: dispatchResult.providerMode,
      provider_ref_id: dispatchResult.providerRefId,
      consent_at: now.toISOString(),
      attempts: 0,
      resend_count: 0,
      expires_at: expiresAt.toISOString(),
      consumed_at: null,
      locked_at: null,
      created_at: now.toISOString()
    };

    await saveOtpSession(sessionRow);

    // Best-effort mark profile as pending if service role + migration exist
    if (hasServiceRoleKey) {
      await supabaseAdmin
        .from('profiles')
        .update({
          kyc_status: 'pending',
          kyc_consent_at: now.toISOString(),
          updated_at: now.toISOString()
        })
        .eq('id', userId);
    }

    const existingMemStatus = memoryUserStatus.get(userId);
    if (!existingMemStatus || existingMemStatus.status !== 'verified') {
      memoryUserStatus.set(userId, {
        status: 'pending',
        verified_at: null,
        masked_aadhaar: maskedAadhaar,
        masked_mobile: maskedMobile,
        reference_id: dispatchResult.providerRefId
      });
    }

    const responsePayload = {
      ok: true,
      verification_session_id: sessionId,
      expires_at: expiresAt.toISOString(),
      resend_available_at: resendAvailableAt.toISOString(),
      masked_mobile: maskedMobile,
      masked_aadhaar: maskedAadhaar,
      mode: dispatchResult.providerMode
    };

    // Never expose OTP in production responses
    if (dispatchResult.providerMode === 'sandbox' && process.env.NODE_ENV !== 'production') {
      responsePayload.sandbox_notice =
        'DEV SANDBOX MODE: OTP logged to server console for local testing.';
      if (dispatchResult.devOtp) {
        responsePayload.dev_otp = dispatchResult.devOtp;
      }
    }

    return res.status(200).json(responsePayload);
  } catch (err) {
    if (err?.status === 429) {
      return res.status(429).json({
        error: err.message,
        retry_after_seconds: err.retryAfterSeconds || 60
      });
    }
    return next(err);
  }
});

router.post('/verify', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const sessionId = String(req.body?.verification_session_id || '').trim();
    const otp = String(req.body?.otp || '').replace(/\D/g, '');

    if (!sessionId) {
      return res.status(400).json({ error: 'Missing verification_session_id.' });
    }

    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Please enter a valid 6-digit numeric OTP.' });
    }

    const { storedIn, session } = await loadOtpSession(sessionId, userId);
    if (!session) {
      return res.status(404).json({
        error: 'Verification session not found. Please request a new OTP.'
      });
    }

    if (session.consumed_at) {
      return res.status(400).json({
        error: 'This OTP has already been used. Please request a new OTP if needed.'
      });
    }

    if (session.locked_at || Number(session.attempts || 0) >= MAX_VERIFY_ATTEMPTS) {
      return res.status(429).json({
        error: 'Too many failed attempts. This verification session is locked. Request a new OTP.'
      });
    }

    if (Date.now() > new Date(session.expires_at).getTime()) {
      return res.status(400).json({
        error: 'OTP has expired (5-minute limit). Please request a new OTP.'
      });
    }

    const verifyResult = await verifyKycOtpWithProvider({ sessionRow: session, otp });
    if (!verifyResult.valid) {
      const nextAttempts = Number(session.attempts || 0) + 1;
      const locked = nextAttempts >= MAX_VERIFY_ATTEMPTS;
      await updateOtpSession(storedIn, sessionId, {
        attempts: nextAttempts,
        ...(locked ? { locked_at: new Date().toISOString() } : {})
      });

      if (locked) {
        return res.status(429).json({
          error:
            'Too many failed OTP attempts (5/5). Session locked — please request a new OTP.'
        });
      }

      return res.status(400).json({
        error: verifyResult.reason || 'Incorrect OTP. Please double-check and try again.',
        attempts_remaining: MAX_VERIFY_ATTEMPTS - nextAttempts
      });
    }

    const verifiedAt = new Date().toISOString();
    const referenceId = verifyResult.referenceId || session.provider_ref_id || `KYC-${sessionId.slice(0, 8).toUpperCase()}`;
    const maskedAadhaar = maskAadhaarFromLast4(session.aadhaar_last4);

    await updateOtpSession(storedIn, sessionId, {
      consumed_at: verifiedAt
    });

    if (hasServiceRoleKey) {
      // Atomic update on public.profiles
      const { error: profileErr } = await supabaseAdmin
        .from('profiles')
        .update({
          kyc_status: 'verified',
          kyc_verified_at: verifiedAt,
          aadhaar_last4: session.aadhaar_last4,
          aadhaar_hash: session.aadhaar_hash,
          kyc_mobile_masked: session.mobile_masked,
          kyc_reference_id: referenceId,
          kyc_consent_at: session.consent_at,
          updated_at: verifiedAt
        })
        .eq('id', userId);

      if (profileErr) {
        console.warn('[Rentables KYC] profiles update warning:', profileErr.message);
      }

      // Sync lightweight non-sensitive metadata on auth user
      await supabaseAdmin.auth.admin
        .updateUserById(userId, {
          user_metadata: {
            ...(req.user.user_metadata || {}),
            kyc_status: 'verified',
            kyc_verified_at: verifiedAt,
            kyc_reference_id: referenceId
          }
        })
        .catch(() => {});
    }

    const verifiedPayload = {
      status: 'verified',
      verified_at: verifiedAt,
      masked_aadhaar: maskedAadhaar,
      masked_mobile: session.mobile_masked,
      reference_id: referenceId
    };
    memoryUserStatus.set(userId, verifiedPayload);

    return res.status(200).json({
      ok: true,
      ...verifiedPayload
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/status', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;

    if (hasServiceRoleKey) {
      const { data, error } = await supabaseAdmin
        .from('profiles')
        .select(
          'kyc_status, kyc_verified_at, aadhaar_last4, kyc_mobile_masked, kyc_reference_id'
        )
        .eq('id', userId)
        .maybeSingle();

      if (!error && data && data.kyc_status) {
        return res.status(200).json({
          ok: true,
          status: data.kyc_status,
          verified_at: data.kyc_verified_at || null,
          masked_aadhaar: data.aadhaar_last4 ? maskAadhaarFromLast4(data.aadhaar_last4) : null,
          masked_mobile: data.kyc_mobile_masked || null,
          reference_id: data.kyc_reference_id || null
        });
      }
    }

    const memStatus = memoryUserStatus.get(userId);
    if (memStatus) {
      return res.status(200).json({ ok: true, ...memStatus });
    }

    const metaStatus = req.user.user_metadata?.kyc_status;
    if (metaStatus === 'verified') {
      return res.status(200).json({
        ok: true,
        status: 'verified',
        verified_at: req.user.user_metadata?.kyc_verified_at || null,
        masked_aadhaar: null,
        masked_mobile: null,
        reference_id: req.user.user_metadata?.kyc_reference_id || null
      });
    }

    return res.status(200).json({
      ok: true,
      status: 'unverified',
      verified_at: null,
      masked_aadhaar: null,
      masked_mobile: null,
      reference_id: null
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
