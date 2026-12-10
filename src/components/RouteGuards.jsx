import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isAdminEmail } from '../lib/admin';
import { useRentables } from '../context/RentablesContext';
import { RentablesTriangleMark } from './RentablesLogoAnimated';

function AuthLoadingScreen() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-4 px-4">
      <div className="animate-pulse">
        <RentablesTriangleMark animated={false} className="w-16 h-16" />
      </div>
      <div className="text-center">
        <p className="font-heading font-extrabold text-sm text-[#134252]">RENTABLES</p>
        <p className="text-xs text-[#134252]/65 mt-0.5">Verifying your session...</p>
      </div>
    </div>
  );
}

/**
 * Blocks unauthenticated access to main app pages and redirects cleanly to `/login`.
 */
export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (!loading && !user) {
      const next = `${location.pathname}${location.search}`;
      const target =
        next && next !== '/' && next !== '/login'
          ? `/login?redirect=${encodeURIComponent(next)}`
          : '/login';
      navigate(target, { replace: true });
    }
  }, [loading, user, location.pathname, location.search, navigate]);

  if (loading || !user) {
    return <AuthLoadingScreen />;
  }

  return children;
}

/**
 * Restricts admin routes strictly to the configured Admin account (`suhankh5498@gmail.com`).
 */
export function AdminRoute({ children }) {
  const { user, isAdmin, loading } = useAuth();
  const { showToast } = useRentables();
  const location = useLocation();
  const navigate = useNavigate();
  const authorized = Boolean(
    user && isAdmin && isAdminEmail(user.email || user.user_metadata?.email)
  );

  React.useEffect(() => {
    if (!loading && !user) {
      const next = `${location.pathname}${location.search}`;
      navigate(`/login?redirect=${encodeURIComponent(next)}`, { replace: true });
      return;
    }
    if (!loading && user && !authorized) {
      showToast('Access denied: Admin privileges required.', 'error');
      navigate('/', { replace: true });
    }
  }, [loading, user, authorized, location.pathname, location.search, navigate, showToast]);

  if (loading || !user || !authorized) {
    return <AuthLoadingScreen />;
  }

  return children;
}

/**
 * Redirects already authenticated users away from `/login` directly into `/`
 * without replaying the PostLoginSplash.
 */
export function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (!loading && user) {
      const params = new URLSearchParams(location.search);
      const redirectTo = params.get('redirect');
      const target =
        redirectTo && redirectTo.startsWith('/') && !redirectTo.startsWith('/login')
          ? redirectTo
          : '/';
      navigate(target, { replace: true });
    }
  }, [loading, user, location.search, navigate]);

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (user) {
    return <AuthLoadingScreen />;
  }

  return children;
}
