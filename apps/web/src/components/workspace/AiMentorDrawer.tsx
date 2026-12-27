import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Gauge, Languages, Sparkles, X } from 'lucide-react';
import type { MentorHintLevel, MentorHintResponse } from '@codelens/shared-types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

interface AiMentorDrawerProps {
  open: boolean;
  onClose: () => void;
  sourceCode: string;
  executionId?: string;
  problemSlug?: string;
  contestId?: string | null;
}

const LEVELS: Array<{ level: MentorHintLevel; short: string }> = [
  { level: 1, short: 'L1 Concept' },
  { level: 2, short: 'L2 Location' },
  { level: 3, short: 'L3 Trace' },
  { level: 4, short: 'L4 Pseudo' },
  { level: 5, short: 'L5 Solution' },
];

export function AiMentorDrawer({
  open,
  onClose,
  sourceCode,
  executionId,
  problemSlug,
  contestId,
}: AiMentorDrawerProps) {
  const { accessToken, user } = useAuthStore();
  const navigate = useNavigate();
  const [language, setLanguage] = useState<'en' | 'ta'>(user?.preferredLanguage ?? 'en');
  const [level, setLevel] = useState<MentorHintLevel>(1);
  const [hint, setHint] = useState<MentorHintResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const requestHint = async (targetLevel: MentorHintLevel, lang = language) => {
    if (!accessToken) return;
    setLevel(targetLevel);
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ hint: MentorHintResponse }>('/mentor/hint', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({
          sourceCode,
          hintLevel: targetLevel,
          language: lang,
          executionId,
          problemSlug,
          contestId: contestId ?? undefined,
        }),
      });
      setHint(res.hint);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to generate mentor hint');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l bg-card shadow-2xl">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2 font-semibold">
          <Bot className="h-4 w-4 text-primary" />
          <span>AI Learning Mentor</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 text-xs"
            onClick={() => {
              const nextLang = language === 'en' ? 'ta' : 'en';
              setLanguage(nextLang);
              if (hint) {
                void requestHint(level, nextLang);
              }
            }}
          >
            <Languages className="h-3.5 w-3.5" />
            {language === 'en' ? 'English' : 'தமிழ்'}
          </Button>
          <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close AI Mentor">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Progressive Hint Level
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LEVELS.map((item) => (
              <Button
                key={item.level}
                size="sm"
                variant={level === item.level && hint ? 'default' : 'outline'}
                className="h-7 text-xs"
                disabled={loading}
                onClick={() => void requestHint(item.level)}
              >
                {item.short}
              </Button>
            ))}
          </div>
        </div>

        {!hint && !error && (
          <div className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
            Choose a hint level above (L1 Conceptual up to L5 Solution Walkthrough). Hints ground
            strictly in your last recorded execution trace, compiler diagnostics, and source code.
          </div>
        )}

        {error && (
          <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">{error}</div>
        )}

        {hint && (
          <div className="space-y-3">
            <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary">{hint.levelLabel}</span>
                <Badge variant="outline" className="text-[10px]">
                  {hint.language === 'ta' ? 'Tamil' : 'English'}
                </Badge>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
                {hint.hintText}
              </p>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-primary" /> Grounded Trace Context
              </div>
              <p className="text-muted-foreground">{hint.groundedSummary}</p>
              {hint.traceObservation &&
                Object.keys(hint.traceObservation.observedVariables).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {Object.entries(hint.traceObservation.observedVariables).map(([k, v]) => (
                      <Badge key={k} variant="secondary" className="font-mono text-[10px]">
                        {k}={v}
                      </Badge>
                    ))}
                  </div>
                )}
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs">
              <div className="mb-1 flex items-center justify-between font-semibold">
                <span className="flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5 text-amber-500" /> Performance &amp; Complexity
                </span>
                <Badge variant="outline" className="text-[10px]">
                  {hint.performanceReport.complexityCertainty}
                </Badge>
              </div>
              <div className="space-y-1 text-muted-foreground">
                <div>
                  Runtime:{' '}
                  <span className="font-mono text-foreground">
                    {hint.performanceReport.measuredRuntimeMs !== null
                      ? `${hint.performanceReport.measuredRuntimeMs} ms`
                      : 'not recorded'}
                  </span>
                </div>
                <div>
                  Estimate:{' '}
                  <span className="font-mono text-foreground">
                    {hint.performanceReport.estimatedComplexity}
                  </span>
                </div>
                <p className="text-[11px] italic">{hint.performanceReport.uncertaintyNote}</p>
              </div>
            </div>

            {hint.nextRecommendation && (
              <div className="flex items-center justify-between rounded-md border p-3 text-xs">
                <div>
                  <div className="font-semibold">Next Practice</div>
                  <div className="text-muted-foreground">{hint.nextRecommendation.title}</div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    void navigate(`/workspace?problem=${hint.nextRecommendation!.slug}`);
                  }}
                >
                  Open
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
