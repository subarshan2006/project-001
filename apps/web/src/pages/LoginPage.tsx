import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Code2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export function LoginPage() {
  const { login } = useAuthStore();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState<boolean>(false);

  useEffect(() => {
    void apiRequest<{ configured: boolean }>('/auth/google/status')
      .then((res) => setGoogleConfigured(res.configured))
      .catch(() => setGoogleConfigured(false));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      void navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Code2 className="h-5 w-5" />
          </div>
          <CardTitle className="text-2xl">Sign in to CodeLens</CardTitle>
          <CardDescription>Access your coding dashboard and profile</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@codelens.edu"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <div className="relative py-2">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Or</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={!googleConfigured}
            onClick={() => {
              window.location.href = '/api/auth/google';
            }}
          >
            {googleConfigured
              ? 'Continue with Google'
              : 'Google OAuth (Configure GOOGLE_CLIENT_ID on server)'}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            New to CodeLens?{' '}
            <Link to="/register" className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>

          {import.meta.env.DEV && (
            <div className="space-y-2 rounded-md border border-dashed bg-muted/30 p-3">
              <div className="text-center text-xs font-semibold text-muted-foreground">
                Quick Demo Login (Dev Mode · Password: DemoPass123!)
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {[
                  { label: 'Student', email: 'student@codelens.demo' },
                  { label: 'Educator', email: 'educator@codelens.demo' },
                  { label: 'Setter', email: 'setter@codelens.demo' },
                  { label: 'Moderator', email: 'moderator@codelens.demo' },
                  { label: 'Admin', email: 'admin@codelens.demo' },
                ].map((demo) => (
                  <Button
                    key={demo.email}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={submitting}
                    onClick={() => {
                      setEmail(demo.email);
                      setPassword('DemoPass123!');
                      setError(null);
                      setSubmitting(true);
                      void login(demo.email, 'DemoPass123!')
                        .then(() => {
                          void navigate('/dashboard');
                        })
                        .catch((err) => {
                          setError(
                            err instanceof ApiClientError ? err.message : 'Demo sign-in failed',
                          );
                        })
                        .finally(() => setSubmitting(false));
                    }}
                  >
                    {demo.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
