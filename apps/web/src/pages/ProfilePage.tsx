import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore, type ThemeMode } from '@/store/themeStore';

export function ProfilePage() {
  const { user, updateProfile } = useAuthStore();
  const { setTheme } = useThemeStore();

  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ta'>(
    user?.preferredLanguage ?? 'en',
  );
  const [themePreference, setThemePreference] = useState<ThemeMode>(
    user?.themePreference ?? 'system',
  );
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setError(null);
    setSaving(true);
    try {
      const updated = await updateProfile({
        name,
        bio,
        preferredLanguage,
        themePreference,
      });
      setTheme(updated.themePreference);
      setSavedMsg('Profile saved to MongoDB.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile & Preferences</h1>
        <p className="text-sm text-muted-foreground">
          Changes persist to your account across logout and login.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Personal Details</CardTitle>
          <CardDescription>Manage your display name, bio, language, and theme</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Display Name</Label>
              <Input
                id="name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio">Bio</Label>
              <Input
                id="bio"
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell peers what algorithms or topics you are focusing on"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="lang">Explanation Language</Label>
                <select
                  id="lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'ta')}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="en">English</option>
                  <option value="ta">Tamil</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="theme">Theme Preference</Label>
                <select
                  id="theme"
                  value={themePreference}
                  onChange={(e) => setThemePreference(e.target.value as ThemeMode)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
            </div>

            {savedMsg && (
              <div className="rounded-md bg-emerald-500/15 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                {savedMsg}
              </div>
            )}
            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
