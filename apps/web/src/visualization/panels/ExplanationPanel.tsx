import { Info } from 'lucide-react';

/**
 * Displays exact plain-English explanation of the current execution step
 * alongside iteration context.
 */
export function ExplanationPanel({
  explanation,
  iterationText,
  stepStatus,
}: {
  explanation: string;
  iterationText: string;
  stepStatus: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-sm">
      <div className="flex items-start gap-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p className="leading-snug text-foreground" data-testid="execution-explanation">
          {explanation}
        </p>
      </div>
      <div className="flex items-center gap-2 text-[11px]">
        <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-muted-foreground">
          Iter: <strong className="text-foreground">{iterationText}</strong>
        </span>
        <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono uppercase text-muted-foreground">
          {stepStatus}
        </span>
      </div>
    </div>
  );
}
