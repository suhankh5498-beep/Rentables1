export const ADMIN_EMAILS = ['suhankh5498@gmail.com', 'elonmusk786k@gmail.com'];

export function isAdminEmail(email) {
  if (!email) return false;
  return ADMIN_EMAILS.includes(String(email).trim().toLowerCase());
}

export function requireAdmin(req, res, next) {
  const email = req.user?.email || req.user?.user_metadata?.email || '';
  if (!isAdminEmail(email)) {
    return res.status(403).json({ error: 'Forbidden: Admin access is restricted.' });
  }
  return next();
}
