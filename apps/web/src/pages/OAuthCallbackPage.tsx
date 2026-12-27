import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';

export function OAuthCallbackPage() {
  const { setTokensAndLoadUser } = useAuthStore();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    const accessToken = params.get('accessToken');
    const refreshToken = params.get('refreshToken');

    if (!accessToken || !refreshToken) {
      setError('Missing OAuth tokens in callback.');
      return;
    }

    void setTokensAndLoadUser(accessToken, refreshToken)
      .then(() => navigate('/dashboard', { replace: true }))
      .catch(() => setError('Failed to finalize Google sign-in.'));
  }, [navigate, setTokensAndLoadUser]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-sm">
      {error ? <p className="text-destructive">{error}</p> : <p>Completing sign-in...</p>}
    </div>
  );
}
