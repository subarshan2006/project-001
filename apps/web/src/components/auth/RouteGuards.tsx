import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '@codelens/shared-types';
import { useAuthStore } from '@/store/authStore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isBootstrapping } = useAuthStore();
  const location = useLocation();

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Restoring your CodeLens session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

export function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { user } = useAuthStore();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!roles.includes(user.role)) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>403 — Access Restricted</CardTitle>
          <CardDescription>
            Your current role (<span className="font-semibold">{user.role}</span>) does not have
            permission to view this workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Role permissions are enforced both in the UI and on the CodeLens API server.
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
