import { ChevronLeft, ChevronRight, ListFilter } from 'lucide-react';
import type { TimelineEntry } from '@codelens/visualization-core';
import { Button } from '@/components/ui/button';
import { useVisualizationStore } from '../store/visualizationStore';
import type { EventFilterKind } from '../types/visualization.types';

const FILTER_OPTIONS: Array<{ id: EventFilterKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'write', label: 'Writes' },
  { id: 'loop', label: 'Loops' },
  { id: 'call', label: 'Calls' },
  { id: 'output', label: 'Output' },
  { id: 'error', label: 'Errors' },
];

function matchesFilter(entry: TimelineEntry, filter: EventFilterKind): boolean {
  if (filter === 'all') return true;
  if (filter === 'write') {
    return (
      entry.hasChange ||
      entry.event === 'VARIABLE_CREATE' ||
      entry.event === 'VARIABLE_UPDATE' ||
      entry.event === 'ARRAY_UPDATE' ||
      entry.event === 'OBJECT_FIELD_UPDATE'
    );
  }
  if (filter === 'loop') return entry.event === 'LOOP_ITERATION' || entry.event === 'BRANCH_DECISION';
  if (filter === 'call') return entry.event === 'METHOD_CALL' || entry.event === 'METHOD_RETURN';
  if (filter === 'output') return entry.hasOutput || entry.event === 'STDOUT';
  if (filter === 'error') return entry.event === 'EXCEPTION' || entry.event === 'STDERR';
  return true;
}

export function ExecutionTimeline({
  stepIndex,
  totalSteps,
  currentLine,
  eventName,
  actionInProgress,
  entries,
  onJumpToStep,
}: {
  stepIndex: number;
  totalSteps: number;
  currentLine: number | null;
  eventName: string;
  actionInProgress?: string | null;
  entries: readonly TimelineEntry[];
  onJumpToStep: (idx: number) => void;
}) {
  const eventFilter = useVisualizationStore((s) => s.eventFilter);
  const setEventFilter = useVisualizationStore((s) => s.setEventFilter);
  const summaryMode = useVisualizationStore((s) => s.summaryMode);
  const setSummaryMode = useVisualizationStore((s) => s.setSummaryMode);

  if (totalSteps <= 1) return null;

  const checkpointCount = entries.filter((t) => t.isCheckpoint).length;

  const jumpFiltered = (dir: -1 | 1) => {
    if (dir === 1) {
      for (let i = stepIndex + 1; i < entries.length; i++) {
        if (matchesFilter(entries[i]!, eventFilter)) {
          onJumpToStep(i);
          return;
        }
      }
    } else {
      for (let i = stepIndex - 1; i >= 0; i--) {
        if (matchesFilter(entries[i]!, eventFilter)) {
          onJumpToStep(i);
          return;
        }
      }
    }
  };

  return (
    <div className="space-y-1.5">
      <input
        type="range"
        aria-label="Execution timeline"
        min={0}
        max={totalSteps - 1}
        value={stepIndex}
        onChange={(e) => onJumpToStep(Number(e.target.value))}
        className="w-full cursor-pointer accent-primary"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2 tabular-nums">
          <span>
            Step <strong className="text-foreground">{stepIndex + 1}</strong> of{' '}
            <strong className="text-foreground">{totalSteps}</strong>
          </span>
          <span>· Checkpoints: {checkpointCount}</span>
          {actionInProgress && (
            <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary">
              {actionInProgress}
            </span>
          )}
        </div>

        <span className="font-mono">
          Line <strong className="text-foreground">{currentLine ?? '—'}</strong> ·{' '}
          {eventName || 'IDLE'}
        </span>
      </div>

      {/* Inspectable Replay Filters + Summary Mode (Rule 7) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
            <ListFilter className="h-3 w-3" /> Jump:
          </span>
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setEventFilter(opt.id)}
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                eventFilter === opt.id
                  ? 'bg-primary/15 text-primary ring-1 ring-primary/40'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <Button
            size="icon"
            variant="ghost"
            className="h-5 w-5"
            aria-label="Previous matching event"
            title={`Previous ${eventFilter} event`}
            onClick={() => jumpFiltered(-1)}
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-5 w-5"
            aria-label="Next matching event"
            title={`Next ${eventFilter} event`}
            onClick={() => jumpFiltered(1)}
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setSummaryMode(!summaryMode)}
          className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
            summaryMode
              ? 'border-primary/50 bg-primary/15 text-primary'
              : 'border-border text-muted-foreground hover:text-foreground'
          }`}
          title="Group consecutive non-output steps into expandable ranges"
        >
          {summaryMode ? 'Summary Mode: Grouped' : 'Summary Mode: All'}
        </button>
      </div>
    </div>
  );
}
