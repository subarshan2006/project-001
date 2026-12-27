/**
 * Console output synchronization panel mirroring stdout up to the current trace step.
 */
export function OutputPanel({ stdout, stderr }: { stdout: string; stderr: string }) {
  return (
    <div className="space-y-1.5 rounded-lg border border-border bg-card p-2.5 text-xs">
      <div className="font-semibold text-foreground">Live Output at Current Step</div>
      <pre
        data-testid="step-stdout-preview"
        className="max-h-24 overflow-auto whitespace-pre rounded border border-border bg-muted/40 p-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-300"
      >
        {stdout || '(no output yet)'}
      </pre>
      {stderr && (
        <pre className="whitespace-pre-wrap rounded border border-destructive/40 bg-destructive/10 p-2 font-mono text-[11px] text-destructive">
          {stderr}
        </pre>
      )}
    </div>
  );
}
