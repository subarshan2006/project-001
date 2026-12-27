import { useEffect, useState } from 'react';
import type { HealthCheckResponse } from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function HealthPage() {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/health')
      .then(async (res) => {
        const data = (await res.json()) as HealthCheckResponse;
        setHealth(data);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to reach API');
      });
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">System Health</h1>
          <p className="text-sm text-muted-foreground">
            Live connectivity across API, MongoDB, Redis, and Java Tracer
          </p>
        </div>
        {health && (
          <Badge variant={health.status === 'ok' ? 'success' : 'warning'}>{health.status}</Badge>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dependencies</CardTitle>
          <CardDescription>Real-time probes from `/api/health`</CardDescription>
        </CardHeader>
        <CardContent>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {!error && !health && <p className="text-sm text-muted-foreground">Checking...</p>}
          {health && (
            <div className="grid gap-3 sm:grid-cols-3">
              {Object.entries(health.dependencies).map(([name, info]) => (
                <div key={name} className="rounded-lg border p-4">
                  <div className="text-xs uppercase text-muted-foreground">{name}</div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="font-semibold capitalize">{info.status}</span>
                    {info.latencyMs !== undefined && (
                      <span className="text-xs text-muted-foreground">{info.latencyMs} ms</span>
                    )}
                  </div>
                  {info.message && (
                    <p className="mt-1 text-xs text-muted-foreground">{info.message}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
