import crypto from 'crypto';

// Verhoeff multiplication table (d), permutation table (p), and inverse table (inv)
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

export function isValidVerhoeff(numStr) {
  const digits = String(numStr || '').replace(/\D/g, '');
  if (!/^\d{12}$/.test(digits)) return false;
  if (/^(\d)\1{11}$/.test(digits)) return false; // Reject trivial repeated digits

  let c = 0;
  const reversed = digits.split('').reverse().map(Number);
  for (let i = 0; i < reversed.length; i += 1) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][reversed[i]]];
  }
  return c === 0;
}

export function normalizeAadhaar(raw) {
  return String(raw || '').replace(/\D/g, '');
}

export function normalizeIndianMobile(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(mobile10) {
  return /^[6-9]\d{9}$/.test(String(mobile10 || ''));
}

export function maskAadhaarFromLast4(last4) {
  const clean = String(last4 || '').replace(/\D/g, '').slice(-4).padStart(4, '*');
  return `XXXX XXXX ${clean}`;
}

export function maskIndianMobile(mobile10) {
  const clean = String(mobile10 || '').replace(/\D/g, '');
  const tail = clean.slice(-4).padStart(4, '*');
  return `+91 ••••••${tail}`;
}

function getKycSecret() {
  return (
    process.env.KYC_HASH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'rentables-dev-kyc-hmac-secret-change-in-prod'
  );
}

export function hashAadhaarOneWay(aadhaar12) {
  return crypto
    .createHmac('sha256', getKycSecret())
    .update(`aadhaar:${aadhaar12}`)
    .digest('hex');
}

export function hashOtpWithSalt(otp, salt) {
  return crypto
    .createHmac('sha256', getKycSecret())
    .update(`${salt}:${String(otp || '').trim()}`)
    .digest('hex');
}

export function timingSafeEqualHex(hexA, hexB) {
  try {
    const a = Buffer.from(String(hexA || ''), 'hex');
    const b = Buffer.from(String(hexB || ''), 'hex');
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
