import type { ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '../api';
import { useAuth } from './AuthContext';

export function FullPageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="full-loader" role="status" aria-live="polite">
      <LoaderCircle className="spin" size={22}/> {label}
    </div>
  );
}

export function RequireGuest({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader label="Checking your session…"/>;
  if (user) {
    if (user.status === 'PENDING') return <Navigate to="/pending" replace/>;
    const from = (location.state as { from?: string } | null)?.from;
    const target = from && from.startsWith('/') && from !== '/login' && from !== '/signup' ? from : '/dashboard';
    return <Navigate to={target} replace/>;
  }
  return <>{children}</>;
}

export function RequirePending({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader label="Checking your session…"/>;
  if (!user) return <Navigate to="/login" replace/>;
  if (user.status === 'ACTIVE') return <Navigate to="/dashboard" replace/>;
  if (user.status !== 'PENDING') return <Navigate to="/login" replace/>;
  return <>{children}</>;
}

export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader label="Restoring your session…"/>;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }}/>;
  }
  if (user.status === 'PENDING') return <Navigate to="/pending" replace/>;
  if (user.status !== 'ACTIVE') return <Navigate to="/login" replace/>;
  return <Outlet/>;
}

export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace/>;
  if (user.status === 'PENDING') return <Navigate to="/pending" replace/>;
  if (user.status !== 'ACTIVE') return <Navigate to="/login" replace/>;
  if (user.role !== role) return <Navigate to="/unauthorized" replace/>;
  return <>{children}</>;
}
