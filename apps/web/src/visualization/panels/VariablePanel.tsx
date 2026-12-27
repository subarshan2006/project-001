import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronDown, ChevronRight, Lock, Sparkles } from 'lucide-react';
import type { PlaybackSpeed, VariableCardView } from '../types/execution.types';
import { scaleDurationSeconds } from '../core/AnimationEngine';

function formatCompact(val: unknown): string {
  if (val === undefined) return '—';
  if (val === null) return 'null';
  if (typeof val === 'string')
    return val.length > 18 ? `${val.slice(0, 16)}…` : JSON.stringify(val);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) return `[${val.length}]`;
  if (typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    if (typeof rec['preview'] === 'string') return rec['preview'];
    if (Array.isArray(rec['$items'])) return `[${rec['$items'].length}]`;
    return `{${Object.keys(rec).length} fields}`;
  }
  return '—';
}

function isExpandable(val: unknown): boolean {
  return typeof val === 'object' && val !== null;
}

/**
 * Floating live variable cards bar displayed above the active scene.
 * Theme-aware across light and dark modes, with explicit in-scope vs out-of-scope badges,
 * type metadata, previous -> current updates, and expandable long-value inspection.
 */
export function VariablePanel({
  variables,
  speed,
  reducedMotion,
}: {
  variables: VariableCardView[];
  speed: PlaybackSpeed;
  reducedMotion: boolean;
}) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const animDur = scaleDurationSeconds('variableUpdate', speed, reducedMotion);

  if (variables.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card/70 px-3 py-2 text-xs text-muted-foreground">
        No variables in scope yet. Step forward to observe variable creation.
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-2">
        <AnimatePresence mode="popLayout">
          {variables.map((v) => {
            const borderClass = !v.inScope
              ? 'border-dashed border-border bg-muted/40 opacity-80'
              : v.changeKind === 'created'
                ? 'border-2 border-sky-500 bg-sky-500/10 shadow-sm shadow-sky-500/10'
                : v.changeKind === 'updated'
                  ? 'border-2 border-violet-500 bg-violet-500/10 shadow-sm shadow-violet-500/10'
                  : 'border border-border bg-card';

            const expandable = isExpandable(v.value);
            const isExpanded = expandedKey === v.key;

            return (
              <motion.div
                key={v.key}
                layout={!reducedMotion}
                initial={reducedMotion ? false : { opacity: 0, y: -6, scale: 0.94 }}
                animate={{
                  opacity: v.inScope ? 1 : 0.78,
                  y: 0,
                  scale: v.changed && !reducedMotion ? [1, 1.03, 1] : 1,
                }}
                exit={reducedMotion ? undefined : { opacity: 0, scale: 0.9 }}
                transition={{ duration: animDur }}
                className={`min-w-[124px] rounded-lg px-2.5 py-1.5 text-xs transition-colors ${borderClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-foreground">{v.name}</span>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      !v.inScope
                        ? 'bg-muted text-muted-foreground'
                        : v.changeKind === 'updated'
                          ? 'bg-violet-500/20 text-violet-700 dark:text-violet-200'
                          : v.changeKind === 'created'
                            ? 'bg-sky-500/20 text-sky-700 dark:text-sky-200'
                            : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {!v.inScope && <Lock className="h-2.5 w-2.5" />}
                    {v.changed && v.inScope && <Sparkles className="h-2.5 w-2.5" />}
                    {v.scopeBadge}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 font-mono text-sm font-bold tabular-nums text-foreground">
                    {v.previousValue !== undefined && v.inScope && (
                      <>
                        <span className="text-xs font-normal text-muted-foreground line-through">
                          {formatCompact(v.previousValue)}
                        </span>
                        <ArrowRight className="h-3 w-3 text-violet-500" />
                      </>
                    )}
                    <span data-testid={`var-value-${v.name}`}>{formatCompact(v.value)}</span>
                  </div>

                  {expandable && (
                    <button
                      type="button"
                      aria-label={`Inspect object ${v.name}`}
                      onClick={() => setExpandedKey(isExpanded ? null : v.key)}
                      className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>

                <div className="mt-0.5 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span className="font-mono">{v.typeName}</span>
                  <span className="tabular-nums">
                    {!v.inScope ? 'last eval' : v.line ? `L${v.line}` : ''}
                  </span>
                </div>

                {isExpanded && expandable && (
                  <pre className="mt-1.5 max-h-28 overflow-auto rounded border border-border bg-background/90 p-1.5 font-mono text-[10px] text-foreground">
                    {JSON.stringify(v.value, null, 2)}
                  </pre>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
