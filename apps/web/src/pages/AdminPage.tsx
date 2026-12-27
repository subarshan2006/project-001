import { useCallback, useEffect, useState } from 'react';
import { USER_ROLES, type UserPublic, type UserRole } from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

interface AdminUsersResponse {
  users: UserPublic[];
  totalUsers: number;
  roleCounts: Record<string, number>;
}

export function AdminPage() {
  const { accessToken, user: currentUser } = useAuthStore();
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!accessToken) return;
    try {
      const res = await apiRequest<AdminUsersResponse>('/admin/users', { accessToken });
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load users');
    }
  }, [accessToken]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (userId: string, role: UserRole) => {
    if (!accessToken) return;
    setUpdatingId(userId);
    try {
      await apiRequest<{ user: UserPublic }>(`/admin/users/${userId}/role`, {
        method: 'PATCH',
        accessToken,
        body: JSON.stringify({ role }),
      });
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to update role');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin Console</h1>
        <p className="text-sm text-muted-foreground">
          Manage platform users and enforce role-based access permissions.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-5">
            {USER_ROLES.map((role) => (
              <Card key={role}>
                <CardHeader className="pb-2">
                  <CardDescription className="capitalize">{role.replace('_', ' ')}</CardDescription>
                  <CardTitle className="text-2xl">{data.roleCounts[role] ?? 0}</CardTitle>
                </CardHeader>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Registered Users ({data.totalUsers})</CardTitle>
              <CardDescription>Server-enforced RBAC role management</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id} className="border-b last:border-0">
                      <td className="py-3 pr-4 font-medium">{u.name}</td>
                      <td className="py-3 pr-4 text-muted-foreground">{u.email}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={u.emailVerified ? 'success' : 'warning'}>
                          {u.emailVerified ? 'Verified' : 'Pending'}
                        </Badge>
                      </td>
                      <td className="py-3">
                        <select
                          aria-label={`Role for ${u.email}`}
                          value={u.role}
                          disabled={updatingId === u.id || u.id === currentUser?.id}
                          onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                          className="rounded-md border border-input bg-background px-2 py-1 text-xs capitalize"
                        >
                          {USER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r.replace('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
