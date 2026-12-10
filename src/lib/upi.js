/**
 * Centralized NPCI-compliant UPI URI Builder, App Launcher, and Split Payment Helper.
 */

export const RENTABLES_UPI_ID = (
  import.meta.env.VITE_RENTABLES_UPI_ID || 'rentables@okaxis'
).trim();

export const RENTABLES_MERCHANT_NAME = (
  import.meta.env.VITE_RENTABLES_MERCHANT_NAME || 'Rentables'
).trim();

export const IS_PLACEHOLDER_UPI =
  !import.meta.env.VITE_RENTABLES_UPI_ID ||
  RENTABLES_UPI_ID.toLowerCase() === 'rentables@okaxis';

export const UPI_APPS = [
  {
    id: 'UPI_GPAY',
    label: 'Google Pay',
    shortLabel: 'GPay',
    accent: '#1A73E8',
    bgClass: 'bg-[#EEF4FF] border-[#1A73E8]/30 text-[#134252]',
    scheme: 'tez://upi/pay'
  },
  {
    id: 'UPI_PHONEPE',
    label: 'PhonePe',
    shortLabel: 'PhonePe',
    accent: '#5F259F',
    bgClass: 'bg-[#F4EEFF] border-[#5F259F]/30 text-[#134252]',
    scheme: 'phonepe://pay'
  },
  {
    id: 'UPI_PAYTM',
    label: 'Paytm',
    shortLabel: 'Paytm',
    accent: '#00BAF2',
    bgClass: 'bg-[#E9F9FF] border-[#00BAF2]/35 text-[#134252]',
    scheme: 'paytmmp://pay'
  }
];

/**
 * Splits total rental amount cleanly into 50% upfront + 50% balance so both sum exactly to total.
 */
export function calculateSplitAmounts(totalAmount) {
  const total = Math.max(0, Math.round(Number(totalAmount) || 0));
  const upfront = Math.ceil(total / 2);
  const balance = total - upfront;
  return { total, upfront, balance };
}

export function buildUpiQuery({ amount, orderRef, note }) {
  const params = new URLSearchParams({
    pa: RENTABLES_UPI_ID,
    pn: RENTABLES_MERCHANT_NAME,
    am: String(Math.max(1, Math.round(Number(amount) || 0))),
    cu: 'INR',
    tn: note || 'Rentables 50% Rental Payment',
    tr: orderRef || `REN-${Date.now()}`
  });
  return params.toString();
}

export function buildUpiUri({ amount, orderRef, note }) {
  return `upi://pay?${buildUpiQuery({ amount, orderRef, note })}`;
}

export function buildAppSpecificUpiUri(appId, params) {
  const query = buildUpiQuery(params);
  const app = UPI_APPS.find((a) => a.id === appId);
  if (!app) return `upi://pay?${query}`;
  return `${app.scheme}?${query}`;
}

/**
 * Launches the chosen UPI app on mobile with automatic fallback to standard `upi://pay?...`.
 */
export function launchUpiApp(appId, params) {
  const primaryUri = buildAppSpecificUpiUri(appId, params);
  const fallbackUri = buildUpiUri(params);
  window.location.href = primaryUri;
  setTimeout(() => {
    if (document.visibilityState === 'visible') {
      window.location.href = fallbackUri;
    }
  }, 900);
}

export function isValidUtr(utr) {
  return /^\d{12}$/.test(String(utr || '').trim());
}

/**
 * Pluggable UPI verification adapter.
 * // TODO: Plug in Razorpay / Cashfree webhook auto-verification here later
 */
export async function submitUpiPaymentVerification({ method, utr, amount, orderRef }) {
  return {
    ok: true,
    method,
    utr: String(utr || '').trim(),
    amount,
    orderRef,
    status: 'pending_verification'
  };
}
