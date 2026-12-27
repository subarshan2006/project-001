import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, CheckCircle2, Code2, Flame, Plus, Search, Sparkles, Trophy } from 'lucide-react';
import type {
  ChallengeType,
  ProblemDifficulty,
  ProblemSummaryPublic,
} from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

interface ProblemListResponse {
  problems: ProblemSummaryPublic[];
  topics: string[];
  dailyChallenge: ProblemSummaryPublic | null;
  totalCount: number;
  userStats: {
    solvedCount: number;
    streakCount: number;
    bookmarkedCount: number;
  };
}

const CHALLENGE_LABELS: Record<ChallengeType, string> = {
  standard: 'Standard Java',
  function_signature: 'Function Mode',
  reverse_coding: 'Reverse Coding',
  predict_output: 'Predict Output',
};

export function ProblemsPage() {
  const { accessToken, user } = useAuthStore();
  const navigate = useNavigate();
  const [data, setData] = useState<ProblemListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<'all' | ProblemDifficulty>('all');
  const [topic, setTopic] = useState('all');
  const [challengeType, setChallengeType] = useState<'all' | ChallengeType>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createSlug, setCreateSlug] = useState('');
  const [createDifficulty, setCreateDifficulty] = useState<ProblemDifficulty>('easy');
  const [createTopics, setCreateTopics] = useState('Arrays');
  const [createDescription, setCreateDescription] = useState('');
  const [createSampleIn, setCreateSampleIn] = useState('5\n');
  const [createSampleOut, setCreateSampleOut] = useState('5\n');
  const [createMsg, setCreateMsg] = useState<string | null>(null);

  const canAuthor = user?.role === 'problem_setter' || user?.role === 'admin';

  const loadProblems = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (difficulty !== 'all') params.set('difficulty', difficulty);
      if (topic !== 'all') params.set('topic', topic);
      if (challengeType !== 'all') params.set('challengeType', challengeType);
      if (query.trim()) params.set('q', query.trim());
      if (bookmarkedOnly) params.set('bookmarked', 'true');

      const res = await apiRequest<ProblemListResponse>(`/problems?${params.toString()}`, {
        accessToken,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load problems');
    } finally {
      setLoading(false);
    }
  }, [accessToken, bookmarkedOnly, challengeType, difficulty, query, topic]);

  useEffect(() => {
    void loadProblems();
  }, [loadProblems]);

  const toggleBookmark = async (slug: string) => {
    if (!accessToken) return;
    try {
      await apiRequest(`/problems/${slug}/bookmark`, { method: 'POST', accessToken });
      await loadProblems();
    } catch {
      // ignore
    }
  };

  const handleCreateProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setCreateMsg(null);
    try {
      await apiRequest('/problems', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          slug: createSlug.trim().toLowerCase(),
          title: createTitle.trim(),
          difficulty: createDifficulty,
          topics: createTopics
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          challengeType: 'standard',
          description: createDescription.trim(),
          constraints: ['1 <= N <= 10^4'],
          starterCode:
            'import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n    Scanner sc = new Scanner(System.in);\n  }\n}\n',
          visibleTestCases: [
            {
              id: 'v-1',
              name: 'Sample 1',
              stdin: createSampleIn,
              expectedOutput: createSampleOut,
            },
          ],
          hiddenTestCases: [],
        }),
      });
      setCreateMsg('Problem published to problem bank.');
      setCreateTitle('');
      setCreateSlug('');
      setCreateDescription('');
      setShowCreateForm(false);
      await loadProblems();
    } catch (err) {
      setCreateMsg(err instanceof ApiClientError ? err.message : 'Failed to create problem');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Problem Bank &amp; Online Judge</h1>
          <p className="text-sm text-muted-foreground">
            Solve curated Java DSA challenges, reverse-coding puzzles, function harnesses, and
            output-prediction drills.
          </p>
        </div>
        {canAuthor && (
          <Button onClick={() => setShowCreateForm((v) => !v)} className="gap-1.5">
            <Plus className="h-4 w-4" />
            {showCreateForm ? 'Close Studio Form' : 'Create Problem'}
          </Button>
        )}
      </div>

      {data && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Problems Solved
              </CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {data.userStats.solvedCount} / {data.totalCount}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Flame className="h-4 w-4 text-amber-500" /> Daily Solve Streak
              </CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {data.userStats.streakCount} day{data.userStats.streakCount === 1 ? '' : 's'}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Bookmark className="h-4 w-4 text-primary" /> Bookmarked
              </CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              {data.userStats.bookmarkedCount}
            </CardContent>
          </Card>
        </div>
      )}

      {data?.dailyChallenge && (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary" />
                Daily Challenge: {data.dailyChallenge.title}
              </CardTitle>
              <CardDescription>
                Topics: {data.dailyChallenge.topics.join(', ')} · Keep your streak alive!
              </CardDescription>
            </div>
            <Button
              size="sm"
              onClick={() => void navigate(`/workspace?problem=${data.dailyChallenge!.slug}`)}
            >
              <Code2 className="mr-1.5 h-3.5 w-3.5" /> Solve Daily
            </Button>
          </CardHeader>
        </Card>
      )}

      {showCreateForm && canAuthor && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Author New Java Problem</CardTitle>
            <CardDescription>Visible to problem setters and administrators only.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleCreateProblem(e)}
              className="grid gap-3 md:grid-cols-2"
            >
              <div className="space-y-1">
                <Label htmlFor="cp-slug">Slug</Label>
                <Input
                  id="cp-slug"
                  placeholder="custom-two-sum"
                  value={createSlug}
                  onChange={(e) => setCreateSlug(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-title">Title</Label>
                <Input
                  id="cp-title"
                  placeholder="Custom Two Sum"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-diff">Difficulty</Label>
                <select
                  id="cp-diff"
                  value={createDifficulty}
                  onChange={(e) => setCreateDifficulty(e.target.value as ProblemDifficulty)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-topics">Topics (comma-separated)</Label>
                <Input
                  id="cp-topics"
                  value={createTopics}
                  onChange={(e) => setCreateTopics(e.target.value)}
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="cp-desc">Description</Label>
                <textarea
                  id="cp-desc"
                  rows={3}
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  className="w-full rounded-md border border-input bg-background p-2 text-sm"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-in">Sample stdin</Label>
                <Input
                  id="cp-in"
                  value={createSampleIn}
                  onChange={(e) => setCreateSampleIn(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-out">Expected stdout</Label>
                <Input
                  id="cp-out"
                  value={createSampleOut}
                  onChange={(e) => setCreateSampleOut(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-3 md:col-span-2">
                <Button type="submit" size="sm">
                  Publish Problem
                </Button>
                {createMsg && <span className="text-xs text-muted-foreground">{createMsg}</span>}
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 pt-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, topic, or slug..."
              className="pl-8"
            />
          </div>

          <select
            aria-label="Filter difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as 'all' | ProblemDifficulty)}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="all">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>

          <select
            aria-label="Filter topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="all">All Topics</option>
            {(data?.topics ?? []).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter challenge type"
            value={challengeType}
            onChange={(e) => setChallengeType(e.target.value as 'all' | ChallengeType)}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="all">All Challenge Types</option>
            <option value="standard">Standard Java</option>
            <option value="function_signature">Function Mode</option>
            <option value="reverse_coding">Reverse Coding</option>
            <option value="predict_output">Predict Output</option>
          </select>

          <Button
            variant={bookmarkedOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setBookmarkedOnly((v) => !v)}
          >
            <Bookmark className="mr-1.5 h-3.5 w-3.5" />
            Bookmarks
          </Button>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      {loading ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          Loading problem bank...
        </div>
      ) : (
        <div className="grid gap-3">
          {(data?.problems ?? []).map((p) => (
            <Card key={p.id} className="transition-colors hover:border-primary/40">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {p.solved && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                    <Link
                      to={`/workspace?problem=${p.slug}`}
                      className="font-semibold hover:text-primary hover:underline"
                    >
                      {p.title}
                    </Link>
                    <Badge
                      variant={
                        p.difficulty === 'easy'
                          ? 'success'
                          : p.difficulty === 'medium'
                            ? 'warning'
                            : 'destructive'
                      }
                      className="capitalize"
                    >
                      {p.difficulty}
                    </Badge>
                    <Badge variant="outline">{CHALLENGE_LABELS[p.challengeType]}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {p.topics.map((t) => (
                      <span key={t} className="rounded bg-muted px-1.5 py-0.5">
                        {t}
                      </span>
                    ))}
                    {p.submissionCount > 0 && (
                      <span className="ml-2 flex items-center gap-1">
                        <Trophy className="h-3 w-3" />
                        {Math.round((p.acceptanceCount / p.submissionCount) * 100)}% acceptance (
                        {p.submissionCount})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="icon"
                    variant={p.bookmarked ? 'secondary' : 'ghost'}
                    onClick={() => void toggleBookmark(p.slug)}
                    aria-label="Toggle bookmark"
                  >
                    <Bookmark className="h-4 w-4" />
                  </Button>
                  <Button size="sm" onClick={() => void navigate(`/workspace?problem=${p.slug}`)}>
                    Solve
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
