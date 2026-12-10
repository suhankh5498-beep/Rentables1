/**
 * Single source of truth for authorized Rentables Admin accounts.
 * ONLY these two authenticated email IDs have Admin privileges.
 */
export const ADMIN_EMAILS = [
  'suhankh5498@gmail.com',
  'elonmusk786k@gmail.com'
];

export const ADMIN_EMAIL = ADMIN_EMAILS[0];

export function isAdminEmail(email) {
  if (!email) return false;
  return ADMIN_EMAILS.includes(String(email).trim().toLowerCase());
}
