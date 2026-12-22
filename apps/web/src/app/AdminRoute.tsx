import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useRole } from '@/shared/app-state/roles';

export function AdminRoute({ children }: { children: ReactNode }) {
  const { admin } = useRole();
  if (!admin) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
