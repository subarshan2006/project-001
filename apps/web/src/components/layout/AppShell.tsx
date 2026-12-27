import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Building2,
  Code2,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Monitor,
  Moon,
  Shield,
  ShieldAlert,
  Sun,
  TerminalSquare,
  Trophy,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import type { UserRole } from '@codelens/shared-types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { apiRequest } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore, type ThemeMode } from '@/store/themeStore';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: UserRole[];
  tag?: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/problems', label: 'Problem Bank', icon: TerminalSquare, tag: 'S13' },
  { to: '/progress', label: 'Learning Roadmap', icon: Compass, tag: 'S14' },
  { to: '/contests', label: 'Contests & Battles', icon: Trophy, tag: 'S15' },
  { to: '/campus', label: 'Campus Hub', icon: Building2, tag: 'S15' },
  { to: '/workspace', label: 'Coding Workspace', icon: Code2, tag: 'Java' },
  { to: '/profile', label: 'Profile & Settings', icon: UserIcon },
  { to: '/educator', label: 'Educator Hub', icon: BookOpen, roles: ['educator', 'admin'] },
  {
    to: '/problem-setter',
    label: 'Problem Studio',
    icon: Wrench,
    roles: ['problem_setter', 'admin'],
  },
  { to: '/moderator', label: 'Moderation', icon: ShieldAlert, roles: ['moderator', 'admin'] },
  { to: '/admin', label: 'Admin Console', icon: Shield, roles: ['admin'] },
  { to: '/health', label: 'System Health', icon: Activity },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, accessToken, logout, lastVerificationPreviewToken } = useAuthStore();
  const { theme, setTheme } = useThemeStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [fbCategory, setFbCategory] = useState<'bug' | 'feature' | 'visualizer' | 'general'>(
    'general',
  );
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState('');
  const [fbStatus, setFbStatus] = useState<string | null>(null);
  const navigate = useNavigate();

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || fbMessage.trim().length < 5) return;
    setFbStatus(null);
    try {
      await apiRequest('/feedback', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          category: fbCategory,
          rating: fbRating,
          message: fbMessage.trim(),
          pagePath: typeof window !== 'undefined' ? window.location.pathname : '/',
        }),
      });
      setFbMessage('');
      setFbStatus('Thank you! Feedback recorded.');
    } catch {
      setFbStatus('Failed to send feedback.');
    }
  };

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role)),
  );

  const handleThemeCycle = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length] ?? 'system';
    setTheme(next);
  };

  const handleLogout = async () => {
    await logout();
    void navigate('/login');
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <Link to="/dashboard" className="flex items-center gap-2.5 font-bold tracking-tight">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-500 text-white shadow-sm shadow-blue-500/25">
              <Code2 className="h-4 w-4" />
            </div>
            <span className="bg-gradient-to-r from-foreground to-foreground/75 bg-clip-text text-lg">
              CodeLens
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.tag && (
                  <span className="rounded bg-background/20 px-1.5 py-0.5 text-[10px]">
                    {item.tag}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {user && (
        <div className="space-y-3 border-t pt-4">
          <div className="px-2">
            <div className="truncate text-sm font-medium">{user.name}</div>
            <div className="truncate text-xs text-muted-foreground">{user.email}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant="secondary" className="capitalize">
                {user.role.replace('_', ' ')}
              </Badge>
              <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                {user.emailVerified ? 'Verified' : 'Unverified'}
              </Badge>
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={() => {
              setFbStatus(null);
              setFeedbackOpen(true);
            }}
          >
            <MessageSquarePlus className="h-4 w-4" />
            Send Feedback
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r bg-card lg:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-card shadow-xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b bg-card px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <span className="text-sm font-medium text-muted-foreground">
              Universal Code Execution & Visual Learning
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleThemeCycle}
              aria-label="Toggle theme"
              className="gap-1.5"
            >
              <ThemeIcon className="h-4 w-4" />
              <span className="hidden capitalize sm:inline">{theme}</span>
            </Button>
          </div>
        </header>

        {user && !user.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300 lg:px-6">
            <span>
              Your email address is not verified yet. Verify your account to unlock full account
              recovery.
            </span>
            <Link
              to={
                lastVerificationPreviewToken
                  ? `/verify-email?token=${encodeURIComponent(lastVerificationPreviewToken)}`
                  : '/verify-email'
              }
              className="font-semibold underline"
            >
              Verify email
            </Link>
          </div>
        )}

        <main className="flex-1 p-3 lg:p-5">{children}</main>
      </div>

      {feedbackOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Send platform feedback"
        >
          <div className="w-full max-w-md space-y-4 rounded-lg border bg-card p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Platform Feedback</h2>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setFeedbackOpen(false)}
                aria-label="Close feedback modal"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <form onSubmit={(e) => void submitFeedback(e)} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span>Category</span>
                  <select
                    value={fbCategory}
                    onChange={(e) => setFbCategory(e.target.value as typeof fbCategory)}
                    className="h-8 w-full rounded-md border bg-background px-2"
                  >
                    <option value="general">General</option>
                    <option value="visualizer">Visualizer</option>
                    <option value="feature">Feature Request</option>
                    <option value="bug">Bug Report</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span>Rating (1-5)</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={fbRating}
                    onChange={(e) => setFbRating(Number(e.target.value))}
                    className="h-8 w-full rounded-md border bg-background px-2"
                  />
                </label>
              </div>
              <textarea
                rows={4}
                required
                minLength={5}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder="Share bug details or improvement ideas..."
                className="w-full rounded-md border bg-background p-2 text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{fbStatus ?? ''}</span>
                <Button type="submit" size="sm">
                  Submit Feedback
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
