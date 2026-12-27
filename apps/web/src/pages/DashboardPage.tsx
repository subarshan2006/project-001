import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { UserPublic } from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

interface DashboardData {
  user: UserPublic;
  roleSummary: string;
  platformStatus: {
    currentSprint: number;
    availableModules: Array<{ id: string; label: string; status: string }>;
  };
}

export function DashboardPage() {
  const { accessToken, user } = useAuthStore();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    void apiRequest<DashboardData>('/users/dashboard', { accessToken })
      .then(setDashboard)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load dashboard'),
      );
  }, [accessToken]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Welcome back, {dashboard?.user.name ?? user?.name}
          </h1>
          <p className="text-muted-foreground">
            {dashboard?.roleSummary ?? 'CodeLens learning & execution platform'}
          </p>
        </div>
        <Badge variant="outline" className="capitalize">
          Role: {(dashboard?.user.role ?? user?.role ?? 'student').replace('_', ' ')}
        </Badge>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Account Verification</CardTitle>
            <CardDescription>Email & security status</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Badge variant={user?.emailVerified ? 'success' : 'warning'}>
              {user?.emailVerified ? 'Verified Account' : 'Verification Pending'}
            </Badge>
            <p className="text-xs text-muted-foreground">
              Auth provider: {user?.authProvider ?? 'local'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Preferences</CardTitle>
            <CardDescription>Persisted profile settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>Language: {user?.preferredLanguage === 'ta' ? 'Tamil' : 'English'}</div>
            <div className="capitalize">Theme: {user?.themePreference ?? 'system'}</div>
            <Link to="/profile" className="inline-block text-xs font-medium text-primary underline">
              Edit profile & settings
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Platform Roadmap</CardTitle>
            <CardDescription>Honest module availability</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>Completed: Sprint 1 & Sprint 2</div>
            <div className="text-xs text-muted-foreground">
              Coding Workspace (Sprint 3) and Java Execution/Tracing (Sprints 4–5) are next.
            </div>
            <Link to="/workspace">
              <Button variant="outline" size="sm" className="mt-1">
                Inspect Workspace Roadmap
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {dashboard && (
        <Card>
          <CardHeader>
            <CardTitle>Module Status</CardTitle>
            <CardDescription>Live status reported by the CodeLens API</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2">
              {dashboard.platformStatus.availableModules.map((mod) => (
                <div
                  key={mod.id}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <span className="text-sm font-medium">{mod.label}</span>
                  <Badge variant={mod.status === 'active' ? 'success' : 'secondary'}>
                    {mod.status === 'active' ? 'Active' : mod.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
