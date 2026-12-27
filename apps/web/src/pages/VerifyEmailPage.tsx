import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { UserPublic } from '@codelens/shared-types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const { accessToken, setUser, user } = useAuthStore();

  const [token, setToken] = useState(params.get('token') ?? '');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserPublic }>('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      if (user) {
        setUser(res.user);
      }
      setStatus('Email verified successfully.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!accessToken) return;
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const res = await apiRequest<{
        sent?: boolean;
        alreadyVerified?: boolean;
        emailDispatch?: { previewToken?: string };
      }>('/auth/resend-verification', {
        method: 'POST',
        accessToken,
      });
      if (res.alreadyVerified) {
        setStatus('Your email is already verified.');
      } else {
        if (res.emailDispatch?.previewToken) {
          setToken(res.emailDispatch.previewToken);
        }
        setStatus('Verification email dispatched.');
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to resend verification');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Verify your email</CardTitle>
          <CardDescription>
            Paste your verification token or open the verification link
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="token">Verification Token</Label>
              <Input
                id="token"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Verification token"
              />
            </div>

            {status && (
              <div className="rounded-md bg-emerald-500/15 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                {status}
              </div>
            )}
            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Verifying...' : 'Verify Email'}
            </Button>
          </form>

          {accessToken && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={() => void handleResend()}
            >
              Resend verification token
            </Button>
          )}

          <p className="text-center text-sm text-muted-foreground">
            <Link to={user ? '/dashboard' : '/login'} className="text-primary hover:underline">
              {user ? 'Return to dashboard' : 'Back to sign in'}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
