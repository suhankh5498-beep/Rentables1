import crypto from 'crypto';
import { hashOtpWithSalt, timingSafeEqualHex } from '../utils/kycValidation.js';

/**
 * Pluggable KYC / OTP Provider Adapter
 * Controlled via KYC_PROVIDER_MODE = 'sandbox' | 'live'
 * Live option controlled via KYC_PROVIDER_OPTION = 'aadhaar_ekyc' | 'sms_otp'
 */
export function getKycProviderMode() {
  const mode = String(process.env.KYC_PROVIDER_MODE || 'sandbox').trim().toLowerCase();
  return mode === 'live' ? 'live' : 'sandbox';
}

export function getKycProviderOption() {
  const opt = String(process.env.KYC_PROVIDER_OPTION || 'aadhaar_ekyc').trim().toLowerCase();
  return opt === 'sms_otp' ? 'sms_otp' : 'aadhaar_ekyc';
}

/**
 * Generates and dispatches an OTP for KYC verification.
 * Returns { otpHash, otpSalt, providerMode, providerRefId, devOtp? }
 * Note: devOtp is NEVER returned in production API responses.
 */
export async function dispatchKycOtp({ aadhaar, mobile, userId, maskedMobile }) {
  const mode = getKycProviderMode();
  const option = getKycProviderOption();
  const salt = crypto.randomBytes(16).toString('hex');

  if (mode === 'live') {
    const apiKey = process.env.KYC_PROVIDER_API_KEY?.trim();
    const apiSecret = process.env.KYC_PROVIDER_API_SECRET?.trim();
    const baseUrl = process.env.KYC_PROVIDER_BASE_URL?.trim();

    if (!apiKey || !baseUrl) {
      const err = new Error(
        'Live KYC provider is not configured. Set KYC_PROVIDER_API_KEY and KYC_PROVIDER_BASE_URL.'
      );
      err.status = 503;
      throw err;
    }

    if (option === 'aadhaar_ekyc') {
      // Option A: Licensed UIDAI eKYC/OKYC Provider (Setu / Cashfree / Surepass / Karza)
      // Endpoint contract example: POST `${baseUrl}/aadhaar/generate-otp`
      const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/aadhaar/generate-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          ...(apiSecret ? { 'x-api-secret': apiSecret } : {})
        },
        body: JSON.stringify({
          aadhaar_number: aadhaar,
          consent: 'Y',
          reason: 'Rentables Peer KYC Verification'
        })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const err = new Error(payload?.message || 'KYC provider rejected OTP initiation.');
        err.status = response.status >= 400 && response.status < 500 ? response.status : 502;
        throw err;
      }

      const providerRefId =
        payload?.reference_id || payload?.request_id || payload?.client_id || crypto.randomUUID();

      return {
        otpHash: hashOtpWithSalt(`provider:${providerRefId}`, salt),
        otpSalt: salt,
        providerMode: 'live',
        providerRefId
      };
    }

    // Option B: Mobile SMS OTP Gateway (MSG91 / Twilio / Fast2SMS)
    const otp = String(crypto.randomInt(100000, 1000000));
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/sms/send-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(apiSecret ? { 'x-api-secret': apiSecret } : {})
      },
      body: JSON.stringify({
        mobile: `+91${mobile}`,
        otp,
        purpose: 'RENTABLES_KYC'
      })
    });

    if (!response.ok) {
      const err = new Error('SMS OTP gateway failed to dispatch verification code.');
      err.status = 502;
      throw err;
    }

    return {
      otpHash: hashOtpWithSalt(otp, salt),
      otpSalt: salt,
      providerMode: 'live',
      providerRefId: `sms_${crypto.randomBytes(6).toString('hex')}`
    };
  }

  // Default: SANDBOX mode (cryptographically secure 6-digit OTP, hashed before storage)
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtpWithSalt(otp, salt);
  const providerRefId = `sbx_${crypto.randomBytes(6).toString('hex')}`;

  console.info(
    `[Rentables KYC SANDBOX] User=${userId} Mobile=${maskedMobile} OTP=${otp} Ref=${providerRefId}`
  );

  return {
    otpHash,
    otpSalt: salt,
    providerMode: 'sandbox',
    providerRefId,
    devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined
  };
}

/**
 * Verifies the 6-digit OTP against the stored hash or live eKYC provider.
 */
export async function verifyKycOtpWithProvider({ sessionRow, otp }) {
  const mode = sessionRow.provider_mode || getKycProviderMode();
  const option = getKycProviderOption();

  if (mode === 'live' && option === 'aadhaar_ekyc') {
    const apiKey = process.env.KYC_PROVIDER_API_KEY?.trim();
    const apiSecret = process.env.KYC_PROVIDER_API_SECRET?.trim();
    const baseUrl = process.env.KYC_PROVIDER_BASE_URL?.trim();

    if (!apiKey || !baseUrl) {
      const err = new Error('Live KYC provider credentials are not configured.');
      err.status = 503;
      throw err;
    }

    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/aadhaar/verify-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        ...(apiSecret ? { 'x-api-secret': apiSecret } : {})
      },
      body: JSON.stringify({
        reference_id: sessionRow.provider_ref_id,
        otp: String(otp).trim()
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        valid: false,
        reason: payload?.message || 'OTP verification failed with KYC provider.'
      };
    }

    return {
      valid: true,
      referenceId: payload?.reference_id || sessionRow.provider_ref_id
    };
  }

  // Sandbox & SMS OTP mode: constant-time HMAC hash comparison
  const candidateHash = hashOtpWithSalt(otp, sessionRow.otp_salt);
  const valid = timingSafeEqualHex(candidateHash, sessionRow.otp_hash);

  return {
    valid,
    referenceId: sessionRow.provider_ref_id || `KycRef-${sessionRow.id.slice(0, 8)}`
  };
}
