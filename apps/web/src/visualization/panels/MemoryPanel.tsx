import type { ExecutionSnapshot } from '../types/execution.types';

/**
 * Call Stack & Memory inspection panel synchronized with the current step snapshot.
 */
export function MemoryPanel({ snapshot }: { snapshot: ExecutionSnapshot }) {
  return (
    <div className="space-y-1.5 rounded-lg border border-border bg-card p-2.5 text-xs">
      <div className="font-semibold text-foreground">
        Call Stack ({snapshot.callStack.length})
      </div>
      {snapshot.callStack.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">No active stack frames.</p>
      ) : (
        <div className="space-y-1 font-mono text-[11px]">
          {snapshot.callStack.map((frame) => (
            <div
              key={frame.frameId}
              className="rounded border border-border bg-muted/40 px-2 py-1"
            >
              <div className="font-semibold text-primary">
                {frame.className}.{frame.methodName}() : L{frame.source.line}
              </div>
              <div className="text-muted-foreground">
                {Object.entries(frame.locals)
                  .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
                  .join(', ') || '(no locals)'}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
