import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RequireRole } from '@/components/auth/RouteGuards';
import { AppShell } from '@/components/layout/AppShell';
import { AdminPage } from '@/pages/AdminPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { HealthPage } from '@/pages/HealthPage';
import { LoginPage } from '@/pages/LoginPage';
import { OAuthCallbackPage } from '@/pages/OAuthCallbackPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { RegisterPage } from '@/pages/RegisterPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { RoleWorkspacePage } from '@/pages/RoleWorkspacePage';
import { VerifyEmailPage } from '@/pages/VerifyEmailPage';
import { CodingWorkspacePage } from '@/pages/CodingWorkspacePage';
import { ContestsPage } from '@/pages/ContestsPage';
import { CampusPage } from '@/pages/CampusPage';
import { ModerationPage } from '@/pages/ModerationPage';
import { ProblemsPage } from '@/pages/ProblemsPage';
import { ProgressPage } from '@/pages/ProgressPage';
import { useAuthStore } from '@/store/authStore';
import { applyThemeToDocument, useThemeStore } from '@/store/themeStore';

export function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const userTheme = useAuthStore((s) => s.user?.themePreference);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    if (userTheme) {
      setTheme(userTheme);
    }
  }, [userTheme, setTheme]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/oauth/callback" element={<OAuthCallbackPage />} />

        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <AppShell>
                <DashboardPage />
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/profile"
          element={
            <RequireAuth>
              <AppShell>
                <ProfilePage />
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/workspace"
          element={
            <RequireAuth>
              <AppShell>
                <CodingWorkspacePage />
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/problems"
          element={
            <RequireAuth>
              <AppShell>
                <ProblemsPage />
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/progress"
          element={
            <RequireAuth>
              <AppShell>
                <ProgressPage />
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/contests"
          element={
            <RequireAuth>
              <AppShell>
                <ContestsPage />
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/campus"
          element={
            <RequireAuth>
              <AppShell>
                <CampusPage />
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/educator"
          element={
            <RequireAuth>
              <AppShell>
                <RequireRole roles={['educator', 'admin']}>
                  <RoleWorkspacePage
                    endpoint="/roles/educator/overview"
                    title="Educator Hub"
                    description="Manage classes and assignments"
                  />
                </RequireRole>
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/problem-setter"
          element={
            <RequireAuth>
              <AppShell>
                <RequireRole roles={['problem_setter', 'admin']}>
                  <RoleWorkspacePage
                    endpoint="/roles/problem-setter/overview"
                    title="Problem Studio"
                    description="Create and review coding problems"
                  />
                </RequireRole>
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/moderator"
          element={
            <RequireAuth>
              <AppShell>
                <RequireRole roles={['moderator', 'admin']}>
                  <ModerationPage />
                </RequireRole>
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAuth>
              <AppShell>
                <RequireRole roles={['admin']}>
                  <AdminPage />
                </RequireRole>
              </AppShell>
            </RequireAuth>
          }
        />
        <Route
          path="/health"
          element={
            <RequireAuth>
              <AppShell>
                <HealthPage />
              </AppShell>
            </RequireAuth>
          }
        />

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
