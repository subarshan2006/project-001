import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward, StepForward } from 'lucide-react';
import type { ExecutionTraceDocument } from '@codelens/trace-schema';
import {
  compareTraces,
  createDefaultVisualizationRegistry,
  SUPPORTED_PLAYBACK_SPEEDS,
  TraceTimelineEngine,
  type ArraySequenceViewItem,
  type ArithmeticEventRecord,
  type BacktrackingBoardViewItem,
  type BinaryTreeViewItem,
  type BitOpRecord,
  type BranchEventRecord,
  type CallTreeNode,
  type CollectionViewItem,
  type ConsoleReadRecord,
  type DpTableViewItem,
  type DsuForestViewModel,
  type GraphViewModel,
  type LoopStateRecord,
  type MatrixGridViewItem,
  type ObjectGraphViewModel,
  type PlaybackSpeed,
  type SegmentFenwickViewItem,
  type StringTileViewItem,
  type TrieViewModel,
} from '@codelens/visualization-core';
import {
  BacktrackingBoardPanel,
  BitManipulationPanel,
  DpTablePanel,
  DsuForestPanel,
  SegmentFenwickPanel,
  TriePanel,
} from '@/components/visualizer/AdvancedAlgoPanels';
import { ArrayVisualizerPanel } from '@/components/visualizer/ArrayVisualizerPanel';
import { CollectionsPanel, ObjectGraphPanel } from '@/components/visualizer/LinearStructuresPanel';
import { MatrixVisualizerPanel } from '@/components/visualizer/MatrixVisualizerPanel';
import { StringVisualizerPanel } from '@/components/visualizer/StringVisualizerPanel';
import {
  GraphCytoscapePanel,
  RecursionCallTreePanel,
  TreeHeapPanel,
} from '@/components/visualizer/TreeGraphRecursionPanels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

function formatVal(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return '[unserializable]';
  }
}

export function VisualizationStage({
  traceDoc,
  onActiveLineChange,
  isStale = false,
  partialSimulation = false,
  repairs = [],
  breakpoints = [],
}: {
  traceDoc: ExecutionTraceDocument | null;
  onActiveLineChange: (line: number | null) => void;
  isStale?: boolean;
  partialSimulation?: boolean;
  repairs?: string[];
  breakpoints?: number[];
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [baselineTrace, setBaselineTrace] = useState<ExecutionTraceDocument | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [customNextField, setCustomNextField] = useState('');
  const [explicitGraphVar, setExplicitGraphVar] = useState('');

  const engine = useMemo(
    () => (traceDoc ? new TraceTimelineEngine(traceDoc.events, 25) : null),
    [traceDoc],
  );
  const registry = useMemo(() => createDefaultVisualizationRegistry(), []);
  const timelineEntries = useMemo(() => (engine ? engine.getTimelineEntries() : []), [engine]);

  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(false);
  }, [traceDoc]);

  const snapshot = useMemo(() => {
    if (!engine || engine.totalEvents === 0) return null;
    const raw = engine.getSnapshotAtIndex(stepIndex);
    if (!customNextField.trim() && !explicitGraphVar.trim()) {
      return raw;
    }
    return {
      ...raw,
      customMapping: {
        nextField: customNextField.trim() || undefined,
        explicitGraphMatrixVars: explicitGraphVar.trim() ? [explicitGraphVar.trim()] : undefined,
      },
    };
  }, [customNextField, engine, explicitGraphVar, stepIndex]);

  useEffect(() => {
    onActiveLineChange(snapshot?.activeSource?.line ?? null);
  }, [onActiveLineChange, snapshot?.activeSource?.line]);

  useEffect(() => {
    if (!isPlaying || !engine || engine.totalEvents === 0) return;
    const intervalMs = Math.max(60, Math.round(550 / playbackSpeed));
    const timer = setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= engine.totalEvents - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [engine, isPlaying, playbackSpeed]);

  const panels = useMemo(
    () => (snapshot ? registry.resolvePanels(snapshot) : []),
    [registry, snapshot],
  );

  const comparison = useMemo(() => {
    if (!showCompare || !baselineTrace || !traceDoc) return null;
    return compareTraces(baselineTrace.events, traceDoc.events);
  }, [baselineTrace, showCompare, traceDoc]);

  const jumpToNextBreakpoint = () => {
    if (!traceDoc || breakpoints.length === 0) return;
    const bpSet = new Set(breakpoints);
    const nextIdx = traceDoc.events.findIndex(
      (evt, idx) => idx > stepIndex && bpSet.has(evt.source.line),
    );
    if (nextIdx >= 0) {
      setIsPlaying(false);
      setStepIndex(nextIdx);
    }
  };

  return (
    <MotionConfig reducedMotion={isPlaying ? 'user' : 'always'}>
      <div className="flex h-full flex-col overflow-auto p-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h2 className="text-sm font-semibold">Universal Visualization Stage</h2>
            <p className="text-xs text-muted-foreground">
              Checkpointed state reconstruction · Language-independent
            </p>
          </div>
          {traceDoc && snapshot?.activeEvent ? (
            <Badge variant="success">
              Step {stepIndex + 1} / {traceDoc.events.length}
            </Badge>
          ) : (
            <Badge variant="secondary">Ready</Badge>
          )}
        </div>

        {/* Playback Controls & Timeline */}
        <div className="mt-3 space-y-2 rounded-md border bg-muted/30 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Button
                size="icon"
                variant="ghost"
                disabled={!traceDoc}
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex(0);
                }}
                aria-label="Rewind"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={!traceDoc || stepIndex <= 0}
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((i) => Math.max(0, i - 1));
                }}
                aria-label="Step back"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="outline"
                disabled={!traceDoc}
                onClick={() => setIsPlaying((p) => !p)}
                aria-label="Play or pause"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                disabled={!traceDoc || stepIndex >= traceDoc.events.length - 1}
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((i) => (traceDoc ? Math.min(traceDoc.events.length - 1, i + 1) : i));
                }}
                aria-label="Step forward"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </Button>
              {breakpoints.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-[11px]"
                  disabled={!traceDoc}
                  onClick={jumpToNextBreakpoint}
                  title="Jump to next breakpoint"
                >
                  <StepForward className="h-3 w-3" /> Next BP
                </Button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {traceDoc && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => setBaselineTrace(traceDoc)}
                  >
                    {baselineTrace ? 'Re-pin v1' : 'Pin v1'}
                  </Button>
                  {baselineTrace && (
                    <Button
                      size="sm"
                      variant={showCompare ? 'secondary' : 'outline'}
                      className="h-7 px-2 text-[11px]"
                      onClick={() => setShowCompare((v) => !v)}
                    >
                      Compare
                    </Button>
                  )}
                </>
              )}
              <select
                aria-label="Playback speed"
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(Number(e.target.value) as PlaybackSpeed)}
                className="h-7 rounded border border-input bg-background px-1.5 text-xs"
              >
                {SUPPORTED_PLAYBACK_SPEEDS.map((spd) => (
                  <option key={spd} value={spd}>
                    {spd}×
                  </option>
                ))}
              </select>
            </div>
          </div>

          {traceDoc && traceDoc.events.length > 1 && (
            <div className="space-y-1">
              <input
                type="range"
                aria-label="Trace timeline"
                min={0}
                max={traceDoc.events.length - 1}
                value={stepIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setStepIndex(Number(e.target.value));
                }}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>Checkpoints: {timelineEntries.filter((t) => t.isCheckpoint).length}</span>
                <span>
                  Line {snapshot?.activeSource?.line ?? '-'} · {snapshot?.activeEvent?.event ?? ''}
                </span>
              </div>
            </div>
          )}
        </div>

        {!traceDoc && (
          <div className="mt-4 space-y-2 text-xs text-muted-foreground">
            <p>
              Click <strong>Visualize</strong> to compile with debug info and inspect animated state
              transitions from real recorded execution events.
            </p>
          </div>
        )}

        {traceDoc && snapshot && snapshot.activeEvent && (
          <div className="mt-4 space-y-3 text-xs">
            {isStale && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/15 p-2.5 text-amber-800 dark:text-amber-300">
                <strong>Stale Trace:</strong> Source code changed since this trace was captured.
                Re-run Visualize to refresh.
              </div>
            )}

            {partialSimulation && (
              <div className="space-y-1 rounded-md border border-primary/40 bg-primary/10 p-2.5">
                <div className="font-semibold text-primary">
                  Partial Simulation (temporary repaired copy; original source preserved)
                </div>
                {repairs.length > 0 && (
                  <ul className="list-disc pl-4 text-[11px] text-muted-foreground">
                    {repairs.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {comparison && (
              <div className="space-y-1.5 rounded-md border bg-muted/30 p-2.5">
                <div className="flex items-center justify-between font-semibold">
                  <span>Trace Diff (v1 vs Current)</span>
                  <Badge variant={comparison.stdoutChanged ? 'warning' : 'success'}>
                    {comparison.stdoutChanged ? 'Output Changed' : 'Same Output'}
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Steps: {comparison.baseSteps} → {comparison.candidateSteps}
                </div>
                {comparison.variableDiffs.length > 0 && (
                  <div className="space-y-0.5 font-mono text-[11px]">
                    {comparison.variableDiffs.map((vd) => (
                      <div key={vd.variable}>
                        <span className="text-primary">{vd.variable}:</span>{' '}
                        {formatVal(vd.baseValue)} → {formatVal(vd.candidateValue)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {traceDoc.truncated && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-800 dark:text-amber-300">
                {traceDoc.truncationReason ?? 'Trace reached configured step limit.'}
              </div>
            )}

            {snapshot.unsupportedNotices.length > 0 && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-800 dark:text-amber-300">
                Unsupported: {snapshot.unsupportedNotices.join(' | ')}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 rounded border bg-muted/20 p-2 text-[11px]">
              <span className="font-semibold text-muted-foreground">Field/Graph Mapping:</span>
              <input
                aria-label="Custom next field mapping"
                value={customNextField}
                onChange={(e) => setCustomNextField(e.target.value)}
                placeholder="next field (e.g. link)"
                className="h-6 w-32 rounded border bg-background px-1.5 font-mono text-[11px]"
              />
              <input
                aria-label="Explicit graph matrix variable"
                value={explicitGraphVar}
                onChange={(e) => setExplicitGraphVar(e.target.value)}
                placeholder="graph var (e.g. g)"
                className="h-6 w-28 rounded border bg-background px-1.5 font-mono text-[11px]"
              />
            </div>

            {snapshot.activeException && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-destructive">
                Exception at line {snapshot.activeException.source.line}:{' '}
                {snapshot.activeException.message}
              </div>
            )}

            <div className="flex items-center justify-between rounded-md border p-2.5">
              <div>
                <span className="font-semibold">{snapshot.activeEvent.event}</span>
                <span className="ml-2 text-muted-foreground">
                  {snapshot.activeEvent.source.file}:{snapshot.activeEvent.source.line}
                </span>
              </div>
              <Badge variant="outline">step {snapshot.activeEvent.step}</Badge>
            </div>

            {/* Synchronized Registry Panels */}
            <AnimatePresence mode="popLayout">
              {panels.map((panel) => {
                if (panel.id === 'tree-heap') {
                  const vm = panel.viewModel as { trees: BinaryTreeViewItem[] };
                  return <TreeHeapPanel key={panel.id} trees={vm.trees} />;
                }

                if (panel.id === 'graph-traversal') {
                  const vm = panel.viewModel as GraphViewModel;
                  return <GraphCytoscapePanel key={panel.id} vm={vm} />;
                }

                if (panel.id === 'recursion-call-tree') {
                  const vm = panel.viewModel as { nodes: CallTreeNode[]; activeCallIds: string[] };
                  return (
                    <RecursionCallTreePanel
                      key={panel.id}
                      nodes={vm.nodes}
                      activeCallIds={vm.activeCallIds}
                    />
                  );
                }

                if (panel.id === 'trie-structure') {
                  const vm = panel.viewModel as TrieViewModel;
                  return <TriePanel key={panel.id} vm={vm} />;
                }

                if (panel.id === 'dp-table') {
                  const vm = panel.viewModel as { tables: DpTableViewItem[] };
                  return <DpTablePanel key={panel.id} tables={vm.tables} />;
                }

                if (panel.id === 'backtracking-board') {
                  const vm = panel.viewModel as { boards: BacktrackingBoardViewItem[] };
                  return <BacktrackingBoardPanel key={panel.id} boards={vm.boards} />;
                }

                if (panel.id === 'dsu-forest') {
                  const vm = panel.viewModel as DsuForestViewModel;
                  return <DsuForestPanel key={panel.id} vm={vm} />;
                }

                if (panel.id === 'segment-fenwick') {
                  const vm = panel.viewModel as { trees: SegmentFenwickViewItem[] };
                  return <SegmentFenwickPanel key={panel.id} trees={vm.trees} />;
                }

                if (panel.id === 'bit-manipulation') {
                  const vm = panel.viewModel as { ops: BitOpRecord[] };
                  return <BitManipulationPanel key={panel.id} ops={vm.ops} />;
                }

                if (panel.id === 'object-graph-linked') {
                  const vm = panel.viewModel as ObjectGraphViewModel;
                  return <ObjectGraphPanel key={panel.id} vm={vm} />;
                }

                if (panel.id === 'collection-structures') {
                  const vm = panel.viewModel as { collections: CollectionViewItem[] };
                  return <CollectionsPanel key={panel.id} collections={vm.collections} />;
                }

                if (panel.id === 'matrix-grid') {
                  const vm = panel.viewModel as { matrices: MatrixGridViewItem[] };
                  return <MatrixVisualizerPanel key={panel.id} matrices={vm.matrices} />;
                }

                if (panel.id === 'array-sequence') {
                  const vm = panel.viewModel as { arrays: ArraySequenceViewItem[] };
                  return <ArrayVisualizerPanel key={panel.id} arrays={vm.arrays} />;
                }

                if (panel.id === 'string-tiles') {
                  const vm = panel.viewModel as { strings: StringTileViewItem[] };
                  return <StringVisualizerPanel key={panel.id} strings={vm.strings} />;
                }

                if (panel.id === 'variables-arithmetic') {
                  const vm = panel.viewModel as {
                    variables: Array<{
                      name: string;
                      value: unknown;
                      change?: { previousValue?: unknown; newValue?: unknown };
                    }>;
                    recentArithmetic: ArithmeticEventRecord[];
                  };
                  return (
                    <motion.div
                      key={panel.id}
                      layout
                      initial={{ opacity: 0.7 }}
                      animate={{ opacity: 1 }}
                      className="space-y-2 rounded-md border p-3"
                    >
                      <div className="font-semibold">{panel.label}</div>
                      <div className="grid gap-1.5 font-mono">
                        {vm.variables.map((v) => (
                          <motion.div
                            key={v.name}
                            layout
                            animate={{
                              scale: v.change ? [1, 1.02, 1] : 1,
                            }}
                            transition={{ duration: 0.2 }}
                            className={`flex items-center justify-between gap-2 rounded px-2 py-1 ${
                              v.change ? 'bg-primary/15 ring-1 ring-primary/40' : 'bg-muted/40'
                            }`}
                          >
                            <span className="font-medium text-primary">{v.name}</span>
                            <span className="break-all">
                              {v.change?.previousValue !== undefined && (
                                <span className="mr-1.5 text-muted-foreground line-through">
                                  {formatVal(v.change.previousValue)}
                                </span>
                              )}
                              {formatVal(v.value)}
                            </span>
                          </motion.div>
                        ))}
                      </div>

                      {vm.recentArithmetic.length > 0 && (
                        <div className="space-y-1 border-t pt-2">
                          <div className="text-[11px] font-semibold text-muted-foreground">
                            Recent Arithmetic
                          </div>
                          {vm.recentArithmetic.slice(-3).map((arith) => (
                            <div
                              key={`${arith.step}-${arith.expression}`}
                              className="flex items-center justify-between rounded bg-muted/30 px-2 py-1 font-mono"
                            >
                              <span>{arith.expression}</span>
                              <span className="text-primary">→ {formatVal(arith.result)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  );
                }

                if (panel.id === 'control-flow-loops') {
                  const vm = panel.viewModel as {
                    activeLoops: LoopStateRecord[];
                    recentBranches: BranchEventRecord[];
                  };
                  return (
                    <motion.div key={panel.id} layout className="space-y-2 rounded-md border p-3">
                      <div className="font-semibold">{panel.label}</div>
                      {vm.activeLoops.length > 0 && (
                        <div className="space-y-1.5">
                          {vm.activeLoops.map((loop) => (
                            <div
                              key={loop.loopId}
                              style={{ marginLeft: `${Math.max(0, loop.depth - 1) * 12}px` }}
                              className="flex items-center justify-between rounded border bg-muted/30 px-2.5 py-1.5"
                            >
                              <div>
                                <span className="font-semibold uppercase">{loop.kind}</span>{' '}
                                <span className="font-mono text-muted-foreground">
                                  ({loop.condition || `line ${loop.line}`})
                                </span>
                              </div>
                              <Badge variant={loop.active ? 'success' : 'secondary'}>
                                iter {loop.iteration}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}

                      {vm.recentBranches.length > 0 && (
                        <div className="space-y-1 border-t pt-2">
                          {vm.recentBranches.slice(-3).map((b) => (
                            <div
                              key={`${b.step}-${b.line}`}
                              className="flex items-center justify-between font-mono"
                            >
                              <span>
                                if ({b.condition}) @ L{b.line}
                              </span>
                              <Badge variant={b.taken ? 'success' : 'warning'}>
                                {b.taken ? 'true' : 'false'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  );
                }

                if (panel.id === 'console-pattern') {
                  const vm = panel.viewModel as {
                    stdout: string;
                    rows: string[];
                    stderr: string;
                    inputs: ConsoleReadRecord[];
                  };
                  return (
                    <motion.div key={panel.id} layout className="space-y-2 rounded-md border p-3">
                      <div className="font-semibold">{panel.label}</div>
                      {vm.inputs.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-muted-foreground">
                            Input Consumed
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {vm.inputs.map((inp) => (
                              <Badge key={`${inp.step}-${inp.method}`} variant="outline">
                                {inp.method} → {formatVal(inp.value)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1 rounded bg-muted/40 p-2 font-mono">
                        {vm.rows.length === 0 ? (
                          <span className="text-muted-foreground">(no output yet)</span>
                        ) : (
                          vm.rows.map((row, idx) => (
                            <motion.div
                              key={`${idx}-${row}`}
                              initial={{ opacity: 0.4, x: -4 }}
                              animate={{ opacity: 1, x: 0 }}
                              className="flex items-center gap-2"
                            >
                              <span className="w-5 text-right text-[10px] text-muted-foreground">
                                {idx + 1}
                              </span>
                              <span className="whitespace-pre">{row || ' '}</span>
                            </motion.div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  );
                }

                // Generic fallback panel
                return (
                  <div key={panel.id} className="rounded-md border p-3">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-semibold">{panel.label}</span>
                      {panel.isFallback && <Badge variant="outline">Generic Fallback</Badge>}
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-muted-foreground">
                      {formatVal(panel.viewModel)}
                    </pre>
                  </div>
                );
              })}
            </AnimatePresence>

            {/* Call Stack Panel */}
            <div className="rounded-md border p-3">
              <div className="mb-1.5 font-semibold">Call Stack ({snapshot.callStack.length})</div>
              {snapshot.callStack.length === 0 ? (
                <p className="text-muted-foreground">No active frames.</p>
              ) : (
                <div className="space-y-1.5 font-mono">
                  {snapshot.callStack.map((frame) => (
                    <div key={frame.frameId} className="rounded bg-muted/40 p-2">
                      <div className="font-semibold">
                        {frame.className}.{frame.methodName}() : line {frame.source.line}
                      </div>
                      {Object.keys(frame.locals).length > 0 && (
                        <div className="mt-1 text-muted-foreground">
                          {Object.entries(frame.locals)
                            .map(([lk, lv]) => `${lk}=${formatVal(lv)}`)
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
