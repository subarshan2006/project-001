import { useCallback, useEffect, useState } from 'react';
import { Check, Search, ShieldAlert, XCircle } from 'lucide-react';
import type { PlagiarismReportPublic } from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export function ModerationPage() {
  const { accessToken } = useAuthStore();
  const [reports, setReports] = useState<PlagiarismReportPublic[]>([]);
  const [scanSlug, setScanSlug] = useState('two-sum-indices');
  const [scanSummary, setScanSummary] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    if (!accessToken) return;
    const res = await apiRequest<{ reports: PlagiarismReportPublic[] }>('/campus/reports', {
      accessToken,
    });
    setReports(res.reports);
  }, [accessToken]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const runScan = async () => {
    if (!accessToken) return;
    const res = await apiRequest<{
      scannedUsers: number;
      flaggedReports: PlagiarismReportPublic[];
    }>('/campus/plagiarism/scan', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ problemSlug: scanSlug.trim() }),
    });
    setScanSummary(
      `Scanned ${res.scannedUsers} distinct authors; flagged ${res.flaggedReports.length} pair(s) as pending_review.`,
    );
    await loadReports();
  };

  const reviewReport = async (id: string, status: 'cleared' | 'confirmed') => {
    if (!accessToken) return;
    await apiRequest(`/campus/reports/${id}/review`, {
      method: 'PATCH',
      accessToken,
      body: JSON.stringify({
        status,
        reviewerNote: `Reviewed via Moderator Console (${status})`,
      }),
    });
    await loadReports();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Moderation &amp; Academic Integrity</h1>
        <p className="text-sm text-muted-foreground">
          Run k-gram similarity scans, review student appeals, and adjudicate flagged pairs.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Run Similarity Scan</CardTitle>
          <CardDescription>
            Flags pairs exceeding 72% Jaccard token similarity strictly for human review.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Input
            value={scanSlug}
            onChange={(e) => setScanSlug(e.target.value)}
            placeholder="Problem slug"
            className="max-w-xs"
          />
          <Button size="sm" onClick={() => void runScan()}>
            <Search className="mr-1.5 h-3.5 w-3.5" /> Scan Submissions
          </Button>
          {scanSummary && <span className="text-xs text-muted-foreground">{scanSummary}</span>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-amber-500" /> Similarity Reports Queue (
            {reports.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-xs text-muted-foreground">No similarity reports flagged.</p>
          ) : (
            reports.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">
                      {r.userAName} vs {r.userBName}
                    </span>
                    <Badge variant="outline">{r.problemSlug}</Badge>
                    <Badge
                      variant={
                        r.status === 'cleared'
                          ? 'success'
                          : r.status === 'confirmed'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Similarity: {Math.round(r.similarityScore * 100)}% ({r.matchedTokensCount}{' '}
                    shared 5-grams)
                  </div>
                  {r.appealNote && (
                    <div className="rounded bg-muted p-2 text-xs">Appeal: {r.appealNote}</div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void reviewReport(r.id, 'cleared')}
                  >
                    <Check className="mr-1 h-3.5 w-3.5" /> Clear
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void reviewReport(r.id, 'confirmed')}
                  >
                    <XCircle className="mr-1 h-3.5 w-3.5" /> Confirm
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
