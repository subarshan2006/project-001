import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookCheck, Compass, Flame, Lock, Target, Unlock } from 'lucide-react';
import type { MentorProgressResponse } from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export function ProgressPage() {
  const { accessToken } = useAuthStore();
  const navigate = useNavigate();
  const [progress, setProgress] = useState<MentorProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    setLoading(true);
    void apiRequest<MentorProgressResponse>('/mentor/progress', { accessToken })
      .then((res) => setProgress(res))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [accessToken]);

  if (loading) {
    return (
      <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
        Loading personalized roadmap...
      </div>
    );
  }

  if (error || !progress) {
    return (
      <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">
        {error ?? 'Progress data unavailable'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Personalized DSA Roadmap &amp; Mastery
        </h1>
        <p className="text-sm text-muted-foreground">
          Topic readiness computed directly from your verified Online Judge submissions.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
              <BookCheck className="h-4 w-4 text-emerald-500" /> Problems Mastered
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {progress.solvedCount} / {progress.totalProblems}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
              <Flame className="h-4 w-4 text-amber-500" /> Active Streak
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{progress.streakCount} days</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
              <Target className="h-4 w-4 text-destructive" /> Priority Focus Topics
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {progress.weakTopics.slice(0, 3).map((t) => (
              <Badge key={t} variant="outline">
                {t}
              </Badge>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Compass className="h-4 w-4 text-primary" /> Guided DSA Roadmap
          </CardTitle>
          <CardDescription>
            Complete problems in each stage to unlock the next tier.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {progress.roadmap.map((stage) => (
            <div key={stage.stage} className="space-y-2 rounded-lg border p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{stage.title}</span>
                <Badge variant={stage.unlocked ? 'success' : 'secondary'} className="gap-1">
                  {stage.unlocked ? (
                    <>
                      <Unlock className="h-3 w-3" /> Unlocked
                    </>
                  ) : (
                    <>
                      <Lock className="h-3 w-3" /> Locked
                    </>
                  )}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">Topics: {stage.topics.join(', ')}</div>
              <div className="text-xs font-medium">
                {stage.completedProblems} / {stage.targetProblems} milestone solves
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Topic Mastery Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {progress.topicMastery.map((tm) => (
              <div key={tm.topic} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{tm.topic}</span>
                  <span className="text-muted-foreground">
                    {tm.solved}/{tm.total} ({tm.masteryPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full ${tm.status === 'strong' ? 'bg-emerald-500' : tm.status === 'developing' ? 'bg-amber-500' : 'bg-primary'}`}
                    style={{ width: `${Math.max(4, tm.masteryPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Practice Recommendations</CardTitle>
            <CardDescription>Selected from your lowest-mastery DSA topics.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {progress.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between rounded-md border p-3 text-sm"
              >
                <div>
                  <div className="font-medium">{rec.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {rec.topics.join(', ')} · {rec.difficulty}
                  </div>
                </div>
                <Button size="sm" onClick={() => void navigate(`/workspace?problem=${rec.slug}`)}>
                  Practice
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
