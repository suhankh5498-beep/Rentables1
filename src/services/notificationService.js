/**
 * Isolated admin notification hook for new product listing submissions.
 * Currently operates purely in-app via Supabase Realtime (/admin/approvals).
 */
export async function notifyAdminOnNewListing(_listing) {
  // TODO: Plug in Gmail SMTP trigger here later (e.g., POST /api/listings/request-approval)
  return { ok: true, skipped: true };
}
