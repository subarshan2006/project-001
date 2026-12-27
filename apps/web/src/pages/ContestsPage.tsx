import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Plus, ShieldOff, Swords, Trophy } from 'lucide-react';
import type { BattlePublic, ContestLeaderboardEntry, ContestPublic } from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export function ContestsPage() {
  const { accessToken } = useAuthStore();
  const navigate = useNavigate();
  const [contests, setContests] = useState<ContestPublic[]>([]);
  const [battles, setBattles] = useState<BattlePublic[]>([]);
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<ContestLeaderboardEntry[]>([]);
  const [tab, setTab] = useState<'contests' | 'battles'>('contests');
  const [showCreate, setShowCreate] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newProblemSlug, setNewProblemSlug] = useState('two-sum-indices');
  const [allowMentor, setAllowMentor] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [cRes, bRes] = await Promise.all([
        apiRequest<{ contests: ContestPublic[] }>('/contests', { accessToken }),
        apiRequest<{ battles: BattlePublic[] }>('/contests/battles', { accessToken }),
      ]);
      setContests(cRes.contests);
      setBattles(bRes.battles);
      if (cRes.contests.length > 0 && !selectedContestId) {
        setSelectedContestId(cRes.contests[0]!.id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load contests');
    }
  }, [accessToken, selectedContestId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!accessToken || !selectedContestId) return;
    void apiRequest<{ leaderboard: ContestLeaderboardEntry[] }>(
      `/contests/${selectedContestId}/leaderboard`,
      { accessToken },
    )
      .then((res) => setLeaderboard(res.leaderboard))
      .catch(() => setLeaderboard([]));
  }, [accessToken, selectedContestId]);

  const registerContest = async (id: string) => {
    if (!accessToken) return;
    await apiRequest(`/contests/${id}/register`, { method: 'POST', accessToken });
    await loadData();
  };

  const createPrivateContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setError(null);
    const now = Date.now();
    try {
      await apiRequest('/contests', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          slug: newSlug.trim().toLowerCase(),
          title: newTitle.trim(),
          type: 'private',
          startTime: new Date(now - 60_000).toISOString(),
          endTime: new Date(now + 3 * 3_600_000).toISOString(),
          problemSlugs: [newProblemSlug.trim()],
          allowAiMentor: allowMentor,
        }),
      });
      setShowCreate(false);
      setNewTitle('');
      setNewSlug('');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create contest');
    }
  };

  const createBattle = async () => {
    if (!accessToken) return;
    await apiRequest('/contests/battles', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ problemSlug: 'two-sum-indices' }),
    });
    await loadData();
  };

  const joinBattle = async (battleId: string, problemSlug: string) => {
    if (!accessToken) return;
    await apiRequest(`/contests/battles/${battleId}/join`, { method: 'POST', accessToken });
    void navigate(`/workspace?problem=${problemSlug}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contests &amp; 1v1 Coding Battles</h1>
          <p className="text-sm text-muted-foreground">
            Server-timed weekly rounds, deterministic penalty leaderboards, and live 1v1 duels.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={tab === 'contests' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('contests')}
          >
            <Trophy className="mr-1.5 h-4 w-4" /> Contests
          </Button>
          <Button
            variant={tab === 'battles' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('battles')}
          >
            <Swords className="mr-1.5 h-4 w-4" /> 1v1 Battles ({battles.length})
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      {tab === 'contests' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={() => setShowCreate((v) => !v)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Host Private Contest
            </Button>
          </div>

          {showCreate && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Host Private Practice Contest</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => void createPrivateContest(e)}
                  className="grid gap-3 md:grid-cols-3"
                >
                  <div className="space-y-1">
                    <Label htmlFor="ct-slug">Contest Slug</Label>
                    <Input
                      id="ct-slug"
                      placeholder="campus-sprint-1"
                      value={newSlug}
                      onChange={(e) => setNewSlug(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ct-title">Title</Label>
                    <Input
                      id="ct-title"
                      placeholder="Campus Evening Duel"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ct-prob">Problem Slug</Label>
                    <Input
                      id="ct-prob"
                      value={newProblemSlug}
                      onChange={(e) => setNewProblemSlug(e.target.value)}
                      required
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs md:col-span-3">
                    <input
                      type="checkbox"
                      checked={allowMentor}
                      onChange={(e) => setAllowMentor(e.target.checked)}
                    />
                    Allow AI Mentor hints during contest (off by default for fair ranking)
                  </label>
                  <Button type="submit" size="sm" className="w-fit">
                    Create Contest
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              {contests.map((c) => (
                <Card
                  key={c.id}
                  className={selectedContestId === c.id ? 'border-primary' : undefined}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{c.title}</CardTitle>
                      <Badge variant={c.status === 'live' ? 'success' : 'secondary'}>
                        {c.status.toUpperCase()}
                      </Badge>
                    </div>
                    <CardDescription className="flex flex-wrap items-center gap-2 text-xs">
                      <CalendarClock className="h-3.5 w-3.5" />
                      Ends {new Date(c.endTime).toLocaleDateString()}
                      {!c.allowAiMentor && (
                        <span className="inline-flex items-center gap-1 text-amber-600">
                          <ShieldOff className="h-3 w-3" /> AI Mentor Disabled
                        </span>
                      )}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {c.problemSlugs.map((slug) => (
                        <Button
                          key={slug}
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() =>
                            void navigate(`/workspace?problem=${slug}&contestId=${c.id}`)
                          }
                        >
                          {slug}
                        </Button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setSelectedContestId(c.id)}>
                        Leaderboard
                      </Button>
                      {!c.registered && (
                        <Button size="sm" onClick={() => void registerContest(c.id)}>
                          Register
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Live Contest Leaderboard</CardTitle>
                <CardDescription>
                  Ranked by Problems Solved, then lowest Penalty Minutes.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {leaderboard.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No registered participants yet. Register to compete!
                  </p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {leaderboard.map((row, idx) => (
                      <div
                        key={row.userId}
                        className="flex items-center justify-between rounded border px-3 py-2"
                      >
                        <div>
                          <span className="mr-2 font-bold">#{idx + 1}</span>
                          <span className="font-medium">{row.userName}</span>{' '}
                          <span className="text-muted-foreground">({row.rating} ELO)</span>
                        </div>
                        <div className="font-mono">
                          {row.solvedCount} solved · {row.totalPenaltyMin}m
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => void createBattle()}>
              <Swords className="mr-1.5 h-3.5 w-3.5" /> Start New 1v1 Match (Two Sum)
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {battles.map((b) => (
              <Card key={b.id}>
                <CardContent className="flex items-center justify-between py-4">
                  <div className="space-y-1 text-sm">
                    <div className="font-semibold">
                      {b.playerOneName} vs {b.playerTwoName ?? 'Waiting for opponent...'}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Challenge: {b.problemSlug} · Status: {b.status}
                    </div>
                  </div>
                  {b.status === 'waiting' && (
                    <Button size="sm" onClick={() => void joinBattle(b.id, b.problemSlug)}>
                      Join Duel
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
