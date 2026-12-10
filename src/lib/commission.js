export const PLATFORM_COMMISSION_RATE = 0.025; // 2.5%
export const PLATFORM_COMMISSION_PERCENT = 2.5;

/**
 * Computes Rentables' 2.5% platform commission and the 97.5% owner net payout
 * from the billable rental total (excluding any separate refundable deposit).
 */
export function calculateOrderCommission(billableTotal) {
  const safeBillable = Math.max(0, Number(billableTotal) || 0);
  const commissionAmount = Number((safeBillable * PLATFORM_COMMISSION_RATE).toFixed(2));
  const ownerPayoutAmount = Number((safeBillable - commissionAmount).toFixed(2));

  return {
    commissionRate: PLATFORM_COMMISSION_PERCENT,
    commissionAmount,
    ownerPayoutAmount
  };
}
