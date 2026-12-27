import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

interface RoleOverviewResponse {
  workspace: string;
  accessedByRole: string;
  capabilities: string[];
}

export function RoleWorkspacePage({
  endpoint,
  title,
  description,
}: {
  endpoint: string;
  title: string;
  description: string;
}) {
  const { accessToken } = useAuthStore();
  const [data, setData] = useState<RoleOverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    void apiRequest<RoleOverviewResponse>(endpoint, { accessToken })
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiClientError ? err.message : 'Access check failed');
      });
  }, [accessToken, endpoint]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {data && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{data.workspace}</CardTitle>
              <Badge variant="success" className="capitalize">
                Verified Role: {data.accessedByRole.replace('_', ' ')}
              </Badge>
            </div>
            <CardDescription>Authorized via server-side RBAC check</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {data.capabilities.map((cap) => (
                <li key={cap}>{cap}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
