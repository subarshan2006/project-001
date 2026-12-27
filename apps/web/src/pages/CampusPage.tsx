import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, Building2, ClipboardList, Plus, ShieldAlert, Users } from 'lucide-react';
import type {
  AssignmentPublic,
  CommunityPublic,
  PlagiarismReportPublic,
} from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

interface IntercollegeRow {
  communityId: string;
  name: string;
  collegeCode: string;
  memberCount: number;
  totalSolved: number;
  avgRating: number;
}

interface ProfileCardData {
  name: string;
  role: string;
  solvedCount: number;
  streakCount: number;
  rating: number;
  communities: string[];
}

export function CampusPage() {
  const { accessToken, user } = useAuthStore();
  const navigate = useNavigate();
  const [communities, setCommunities] = useState<CommunityPublic[]>([]);
  const [intercollege, setIntercollege] = useState<IntercollegeRow[]>([]);
  const [assignments, setAssignments] = useState<AssignmentPublic[]>([]);
  const [reports, setReports] = useState<PlagiarismReportPublic[]>([]);
  const [card, setCard] = useState<ProfileCardData | null>(null);

  const [assignTitle, setAssignTitle] = useState('');
  const [assignCommunityId, setAssignCommunityId] = useState('');
  const [assignSlug, setAssignSlug] = useState('two-sum-indices');
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const isEducator = user?.role === 'educator' || user?.role === 'admin';

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    const [cRes, lbRes, aRes, pRes, rRes] = await Promise.all([
      apiRequest<{ communities: CommunityPublic[] }>('/campus/communities', { accessToken }),
      apiRequest<{ leaderboard: IntercollegeRow[] }>('/campus/intercollege-leaderboard', {
        accessToken,
      }),
      apiRequest<{ assignments: AssignmentPublic[] }>('/campus/assignments', { accessToken }),
      apiRequest<{ card: ProfileCardData }>('/campus/profile-card', { accessToken }),
      apiRequest<{ reports: PlagiarismReportPublic[] }>('/campus/reports', { accessToken }),
    ]);
    setCommunities(cRes.communities);
    setIntercollege(lbRes.leaderboard);
    setAssignments(aRes.assignments);
    setCard(pRes.card);
    setReports(rRes.reports);
    if (cRes.communities.length > 0 && !assignCommunityId) {
      setAssignCommunityId(cRes.communities[0]!.id);
    }
  }, [accessToken, assignCommunityId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const joinCommunity = async (id: string) => {
    if (!accessToken) return;
    await apiRequest(`/campus/communities/${id}/join`, { method: 'POST', accessToken });
    await loadAll();
  };

  const createAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setMessage(null);
    try {
      await apiRequest('/campus/assignments', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          title: assignTitle.trim(),
          communityId: assignCommunityId,
          problemSlugs: [assignSlug.trim()],
          dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        }),
      });
      setAssignTitle('');
      setMessage('Assignment published to classroom.');
      await loadAll();
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : 'Failed to create assignment');
    }
  };

  const submitAppeal = async (reportId: string) => {
    if (!accessToken) return;
    const note = appealNotes[reportId] ?? '';
    if (note.trim().length < 5) return;
    await apiRequest(`/campus/reports/${reportId}/appeal`, {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ appealNote: note }),
    });
    setMessage('Appeal submitted for human moderator review.');
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Campus &amp; Community Hub</h1>
        <p className="text-sm text-muted-foreground">
          College chapters, classroom assignments, intercollege rankings, and fairness appeals.
        </p>
      </div>

      {message && (
        <div className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm">
          {message}
        </div>
      )}

      {card && (
        <Card className="border-primary/30 bg-gradient-to-r from-primary/10 via-card to-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" /> Shareable Achievement Card · {card.name}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-4 text-sm">
            <span>
              <strong>{card.solvedCount}</strong> Solved
            </span>
            <span>
              <strong>{card.streakCount}d</strong> Streak
            </span>
            <span>
              <strong>{card.rating}</strong> Rating
            </span>
            <span>Chapters: {card.communities.join(', ') || 'Independent'}</span>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-primary" /> College Communities
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {communities.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm"
              >
                <div>
                  <div className="font-semibold">
                    {c.name} <Badge variant="outline">{c.collegeCode}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {c.description} · {c.memberCount} members
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={c.joined ? 'secondary' : 'default'}
                  disabled={c.joined}
                  onClick={() => void joinCommunity(c.id)}
                >
                  {c.joined ? 'Joined' : 'Join'}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" /> Intercollege Leaderboard
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {intercollege.map((row, idx) => (
              <div
                key={row.communityId}
                className="flex items-center justify-between rounded border px-3 py-2"
              >
                <div>
                  <span className="mr-2 font-bold">#{idx + 1}</span>
                  <span className="font-medium">{row.name}</span>
                </div>
                <div className="font-mono">
                  {row.totalSolved} solved · Avg {row.avgRating} ELO
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-4 w-4 text-primary" /> Classroom Assignments
          </CardTitle>
          <CardDescription>Assigned problem sets from educators.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isEducator && (
            <form
              onSubmit={(e) => void createAssignment(e)}
              className="grid gap-3 rounded-md border bg-muted/30 p-3 md:grid-cols-3"
            >
              <div className="space-y-1">
                <Label htmlFor="as-title">Assignment Title</Label>
                <Input
                  id="as-title"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  placeholder="Week 3: Sliding Window Lab"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="as-prob">Problem Slug</Label>
                <Input
                  id="as-prob"
                  value={assignSlug}
                  onChange={(e) => setAssignSlug(e.target.value)}
                  required
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" size="sm" className="gap-1">
                  <Plus className="h-3.5 w-3.5" /> Assign
                </Button>
              </div>
            </form>
          )}
          <div className="space-y-2">
            {assignments.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active classroom assignments yet.</p>
            ) : (
              assignments.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm"
                >
                  <div>
                    <div className="font-semibold">{a.title}</div>
                    <div className="text-xs text-muted-foreground">
                      By {a.educatorName} · Due {new Date(a.dueDate).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {a.problemSlugs.map((slug) => (
                      <Button
                        key={slug}
                        size="sm"
                        variant="outline"
                        onClick={() => void navigate(`/workspace?problem=${slug}`)}
                      >
                        Solve {slug}
                      </Button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {reports.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-amber-500" /> Similarity &amp; Appeal Center
            </CardTitle>
            <CardDescription>
              Similarity flags always require human moderator review; never automatic guilt.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {reports.map((r) => (
              <div key={r.id} className="space-y-2 rounded border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {r.problemSlug} · {Math.round(r.similarityScore * 100)}% k-gram similarity
                  </span>
                  <Badge variant={r.status === 'cleared' ? 'success' : 'warning'}>{r.status}</Badge>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={appealNotes[r.id] ?? r.appealNote ?? ''}
                    onChange={(e) =>
                      setAppealNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    placeholder="Explain your independent work or collaboration context..."
                    className="h-8 text-xs"
                  />
                  <Button size="sm" variant="outline" onClick={() => void submitAppeal(r.id)}>
                    Submit Appeal
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
