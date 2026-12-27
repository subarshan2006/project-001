import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ListOrdered, Table2, TerminalSquare } from 'lucide-react';
import type { TimelineEntry } from '@codelens/visualization-core';
import { Badge } from '@/components/ui/badge';
import type {
  ExecutionSnapshot,
  PlaybackStatus,
  VariableCardView,
} from '../types/execution.types';
import { useVisualizationStore } from '../store/visualizationStore';
import { MemoryPanel } from './MemoryPanel';
import { OutputPanel } from './OutputPanel';

function formatTableVal(val: unknown): string {
  if (val === undefined) return 'uninitialized / —';
  if (val === null) return 'null';
  if (typeof val === 'string') return JSON.stringify(val);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return '[object]';
  }
}

interface GroupedRange {
  key: string;
  startIndex: number;
  endIndex: number;
  entries: TimelineEntry[];
  hasOutput: boolean;
  hasChange: boolean;
}

function groupTimelineEntries(entries: readonly TimelineEntry[]): GroupedRange[] {
  const groups: GroupedRange[] = [];
  let buffer: TimelineEntry[] = [];

  const flush = () => {
    if (buffer.length === 0) return;
    groups.push({
      key: `grp-${buffer[0]!.index}-${buffer[buffer.length - 1]!.index}`,
      startIndex: buffer[0]!.index,
      endIndex: buffer[buffer.length - 1]!.index,
      entries: buffer,
      hasOutput: buffer.some((e) => e.hasOutput),
      hasChange: buffer.some((e) => e.hasChange),
    });
    buffer = [];
  };

  for (const entry of entries) {
    if (entry.hasOutput || entry.event === 'EXCEPTION' || entry.event === 'PROGRAM_END') {
      flush();
      groups.push({
        key: `single-${entry.index}`,
        startIndex: entry.index,
        endIndex: entry.index,
        entries: [entry],
        hasOutput: entry.hasOutput,
        hasChange: entry.hasChange,
      });
    } else {
      buffer.push(entry);
      if (buffer.length >= 6) flush();
    }
  }
  flush();
  return groups;
}

/**
 * Accessible HTML Inspector outside WebGL (Rule 4, V44, V45):
 * - Polite live-region announcements only on manual steps, pauses, and errors
 * - HTML Value Table with logical IDs, types, scope, before/after values
 * - Ordered Event List supporting Summary Mode range grouping + click-to-jump
 * - Synchronized Raw Console + Call Stack view
 */
export function AccessibleInspectorPanel({
  variables,
  snapshot,
  entries,
  stepIndex,
  stepSummary,
  playbackStatus,
  stdout,
  onJumpToStep,
}: {
  variables: VariableCardView[];
  snapshot: ExecutionSnapshot;
  entries: readonly TimelineEntry[];
  stepIndex: number;
  stepSummary: string;
  playbackStatus: PlaybackStatus;
  stdout: string;
  onJumpToStep: (idx: number) => void;
}) {
  const [tab, setTab] = useState<'table' | 'events' | 'console'>('table');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const summaryMode = useVisualizationStore((s) => s.summaryMode);

  const grouped = useMemo(() => groupTimelineEntries(entries), [entries]);

  // V45: Announce manual steps & errors without flooding live regions during autoplay
  const liveAnnouncement =
    playbackStatus === 'playing' && !snapshot.activeException ? '' : stepSummary;

  return (
    <div className="space-y-2 rounded-xl border border-border bg-card p-3 text-xs shadow-sm">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div role="tablist" aria-label="Execution inspector tabs" className="flex gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'table'}
            onClick={() => setTab('table')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
              tab === 'table'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Values ({variables.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'events'}
            onClick={() => setTab('events')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
              tab === 'events'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            Events ({entries.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'console'}
            onClick={() => setTab('console')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
              tab === 'console'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            }`}
          >
            <TerminalSquare className="h-3.5 w-3.5" />
            Stack & Console
          </button>
        </div>

        <span className="font-mono text-[10px] text-muted-foreground">
          HTML Accessible Inspector
        </span>
      </div>

      {tab === 'table' && (
        <div className="max-h-52 overflow-auto">
          {variables.length === 0 ? (
            <p className="py-2 text-muted-foreground">No variables recorded at this step.</p>
          ) : (
            <table className="w-full border-collapse text-left font-mono text-[11px]">
              <thead className="border-b border-border text-[10px] uppercase text-muted-foreground">
                <tr>
                  <th className="py-1 pr-2">Logical ID</th>
                  <th className="py-1 pr-2">Name</th>
                  <th className="py-1 pr-2">Scope</th>
                  <th className="py-1 pr-2">Type</th>
                  <th className="py-1 pr-2">Prev</th>
                  <th className="py-1 pr-2">Value</th>
                  <th className="py-1">Line</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {variables.map((v) => (
                  <tr key={v.key} className={!v.inScope ? 'opacity-65' : ''}>
                    <td className="py-1 pr-2 text-[10px] text-muted-foreground">{v.key}</td>
                    <td className="py-1 pr-2 font-semibold text-foreground">{v.name}</td>
                    <td className="py-1 pr-2">
                      <Badge variant="outline" className="text-[9px]">
                        {v.scopeBadge}
                      </Badge>
                    </td>
                    <td className="py-1 pr-2 text-muted-foreground">{v.typeName}</td>
                    <td className="py-1 pr-2 text-muted-foreground">
                      {v.previousValue !== undefined ? formatTableVal(v.previousValue) : '—'}
                    </td>
                    <td className="max-w-[200px] truncate py-1 pr-2 font-semibold text-foreground">
                      {formatTableVal(v.value)}
                    </td>
                    <td className="py-1 tabular-nums text-muted-foreground">
                      {v.line ? `L${v.line}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'events' && (
        <div className="max-h-52 space-y-1 overflow-auto font-mono text-[11px]">
          {!summaryMode ? (
            entries.map((e) => {
              const active = e.index === stepIndex;
              return (
                <button
                  key={e.index}
                  type="button"
                  onClick={() => onJumpToStep(e.index)}
                  className={`flex w-full items-center justify-between rounded border px-2 py-1 text-left transition-colors ${
                    active
                      ? 'border-primary bg-primary/15 font-semibold text-foreground'
                      : 'border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground'
                  }`}
                >
                  <span>
                    #{e.index + 1} · {e.event}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {e.hasOutput && <Badge variant="success">OUT</Badge>}
                    {e.hasChange && <Badge variant="secondary">WRITE</Badge>}
                    <span>L{e.line}</span>
                  </span>
                </button>
              );
            })
          ) : (
            grouped.map((g) => {
              const isMulti = g.entries.length > 1;
              const expanded = Boolean(expandedGroups[g.key]);
              const containsCurrent = stepIndex >= g.startIndex && stepIndex <= g.endIndex;
              if (!isMulti) {
                const e = g.entries[0]!;
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => onJumpToStep(e.index)}
                    className={`flex w-full items-center justify-between rounded border px-2 py-1 text-left ${
                      containsCurrent
                        ? 'border-primary bg-primary/15 font-semibold text-foreground'
                        : 'border-border/60 bg-background/60 text-muted-foreground hover:bg-accent'
                    }`}
                  >
                    <span>
                      #{e.index + 1} · {e.event}
                    </span>
                    <span>L{e.line}</span>
                  </button>
                );
              }
              return (
                <div key={g.key} className="rounded border border-border/70 bg-muted/20">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroups((prev) => ({ ...prev, [g.key]: !expanded }))
                    }
                    className={`flex w-full items-center justify-between px-2 py-1 text-left ${
                      containsCurrent ? 'font-semibold text-primary' : 'text-muted-foreground'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      {expanded ? (
                        <ChevronDown className="h-3 w-3" />
                      ) : (
                        <ChevronRight className="h-3 w-3" />
                      )}
                      Steps #{g.startIndex + 1}–#{g.endIndex + 1} ({g.entries.length} events)
                    </span>
                    <span>{g.hasChange ? 'state updates' : 'trace steps'}</span>
                  </button>
                  {expanded && (
                    <div className="space-y-0.5 border-t border-border/60 p-1">
                      {g.entries.map((e) => (
                        <button
                          key={e.index}
                          type="button"
                          onClick={() => onJumpToStep(e.index)}
                          className={`flex w-full items-center justify-between rounded px-2 py-0.5 text-left ${
                            e.index === stepIndex
                              ? 'bg-primary/20 font-semibold text-foreground'
                              : 'text-muted-foreground hover:bg-accent'
                          }`}
                        >
                          <span>
                            #{e.index + 1} · {e.event}
                          </span>
                          <span>L{e.line}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'console' && (
        <div className="grid gap-2 md:grid-cols-2">
          <OutputPanel stdout={stdout} stderr={snapshot.stderr} />
          <MemoryPanel snapshot={snapshot} />
        </div>
      )}
    </div>
  );
}
