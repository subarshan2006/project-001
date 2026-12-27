import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Columns2,
  Eye,
  EyeOff,
  RotateCcw,
  Terminal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ArraySequenceViewItem,
  BacktrackingBoardViewItem,
  BinaryTreeViewItem,
  BitOpRecord,
  CallTreeNode,
  CollectionViewItem,
  DpTableViewItem,
  DsuForestViewModel,
  GraphViewModel,
  MatrixGridViewItem,
  ObjectGraphViewModel,
  SegmentFenwickViewItem,
  StringTileViewItem,
  TrieViewModel,
} from '@codelens/visualization-core';
import { ArrayVisualizerPanel } from '@/components/visualizer/ArrayVisualizerPanel';
import {
  BacktrackingBoardPanel,
  BitManipulationPanel,
  DpTablePanel,
  DsuForestPanel,
  SegmentFenwickPanel,
  TriePanel,
} from '@/components/visualizer/AdvancedAlgoPanels';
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
import type { RegistryResolution } from '../core/VisualizationRegistry';
import { useVisualizationStore } from '../store/visualizationStore';
import type { PatternGridState, ProcessedStepView } from '../types/execution.types';

export interface VisualizationStage2DProps {
  processed: ProcessedStepView | null;
  registryResolution: RegistryResolution | null;
  expectedOutput?: string;
}

function formatWritePreview(delta: string): string {
  return delta.replace(/ /g, '·').replace(/\t/g, '→').replace(/\n/g, '↵');
}

function Pattern2DGrid({
  pattern,
  expectedOutput,
}: {
  pattern: PatternGridState;
  expectedOutput?: string;
}) {
  const showWhitespaceMarks = useVisualizationStore((s) => s.showWhitespaceMarks);
  const setShowWhitespaceMarks = useVisualizationStore((s) => s.setShowWhitespaceMarks);
  const showExpectedLayer = useVisualizationStore((s) => s.showExpectedLayer);
  const setShowExpectedLayer = useVisualizationStore((s) => s.setShowExpectedLayer);
  const selectedEntityId = useVisualizationStore((s) => s.selectedEntityId);
  const setSelectedElement = useVisualizationStore((s) => s.setSelectedElement);

  const lines = pattern.rawLines;

  return (
    <div className="space-y-3">
      {/* Toolbar: Whitespace markers + Expected Output Comparison (hidden by default) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-tight text-foreground">
            2D Faithful Output Grid
          </span>
          <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
            Cursor ({pattern.rawCursorRow + 1}, {pattern.rawCursorCol + 1})
          </Badge>
          {pattern.latestWrite && (
            <Badge variant="secondary" className="font-mono text-[10px]">
              WRITE L{pattern.latestWrite.line}: &quot;{formatWritePreview(pattern.latestWrite.delta)}&quot;
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={showWhitespaceMarks ? 'secondary' : 'outline'}
            className="h-6 px-2 text-[11px]"
            onClick={() => setShowWhitespaceMarks(!showWhitespaceMarks)}
            title="Show/hide spaces (·), tabs (→), and newlines (↵)"
          >
            {showWhitespaceMarks ? (
              <Eye className="mr-1 h-3 w-3" />
            ) : (
              <EyeOff className="mr-1 h-3 w-3" />
            )}
            Whitespace Marks
          </Button>
          {expectedOutput !== undefined && expectedOutput.trim().length > 0 && (
            <Button
              size="sm"
              variant={showExpectedLayer ? 'secondary' : 'outline'}
              className="h-6 px-2 text-[11px]"
              onClick={() => setShowExpectedLayer(!showExpectedLayer)}
              title="Toggle separate expected-output comparison layer"
            >
              <Columns2 className="mr-1 h-3 w-3" />
              {showExpectedLayer ? 'Hide Expected' : 'Compare Expected'}
            </Button>
          )}
        </div>
      </div>

      {/* Monospace Output Grid (V12: preserves leading spaces, tabs, blank rows, wrap vs newline) */}
      <div className="overflow-x-auto rounded-lg border border-border bg-background/80 p-3 font-mono text-xs">
        {lines.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-muted-foreground">
            <span
              className="inline-block h-4 w-2 animate-pulse rounded-sm bg-primary"
              aria-label="Output caret at row 1 column 1"
            />
            <span>Awaiting first output write... (step forward or click Play)</span>
          </div>
        ) : (
          <div className="space-y-1">
            {lines.map((line) => {
              const isCursorRow = line.row === pattern.rawCursorRow;
              return (
                <div
                  key={line.row}
                  className={`flex min-h-[30px] items-center gap-2 rounded px-1.5 py-0.5 ${
                    isCursorRow ? 'bg-primary/5 ring-1 ring-primary/20' : ''
                  }`}
                >
                  <span
                    className={`w-8 shrink-0 select-none text-[10px] tabular-nums ${
                      isCursorRow ? 'font-bold text-primary' : 'text-muted-foreground'
                    }`}
                  >
                    R{line.row + 1}
                  </span>

                  <div className="flex items-center gap-0.5 whitespace-pre">
                    {line.chars.length === 0 && (
                      <span className="select-none rounded border border-dashed border-border/80 px-1.5 py-0.5 text-[10px] italic text-muted-foreground">
                        {line.endedWithNewline ? 'blank row' : 'ready'}
                      </span>
                    )}

                    {line.chars.map((ch) => {
                      const isSelected = selectedEntityId === ch.key;
                      const glyph =
                        ch.kind === 'space'
                          ? showWhitespaceMarks
                            ? '·'
                            : ' '
                          : ch.kind === 'tab'
                            ? showWhitespaceMarks
                              ? '→  '
                              : '    '
                            : ch.char;

                      return (
                        <button
                          key={ch.key}
                          type="button"
                          onClick={() =>
                            setSelectedElement({
                              id: ch.key,
                              label: ch.kind === 'space' ? 'SPACE' : ch.kind === 'tab' ? 'TAB' : ch.char,
                              kind: 'output-char',
                              details: {
                                row: ch.row + 1,
                                column: ch.col + 1,
                                char: ch.char,
                                kind: ch.kind,
                                step: ch.emittedStep,
                              },
                            })
                          }
                          title={`Row ${ch.row + 1}, Col ${ch.col + 1} · Step ${ch.emittedStep}`}
                          className={`inline-flex h-7 min-w-[24px] items-center justify-center rounded border px-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            isSelected
                              ? 'border-2 border-cyan-500 bg-cyan-500/20 text-foreground'
                              : ch.state === 'error'
                                ? 'border-2 border-destructive bg-destructive/20 text-destructive'
                                : ch.state === 'active'
                                  ? 'border-2 border-primary bg-primary/20 text-primary'
                                  : ch.kind !== 'char'
                                    ? showWhitespaceMarks
                                      ? 'border-dashed border-border bg-muted/60 text-muted-foreground'
                                      : 'border-transparent bg-transparent text-transparent'
                                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'
                          }`}
                        >
                          {glyph}
                        </button>
                      );
                    })}

                    {line.endedWithNewline && (
                      <span
                        title="Newline (\\n)"
                        className={`ml-0.5 select-none rounded px-1 text-[10px] ${
                          showWhitespaceMarks
                            ? 'bg-sky-500/15 font-bold text-sky-600 dark:text-sky-300'
                            : 'text-muted-foreground/50'
                        }`}
                      >
                        ↵
                      </span>
                    )}

                    {isCursorRow && (
                      <span
                        aria-label={`Caret at row ${pattern.rawCursorRow + 1} column ${pattern.rawCursorCol + 1}`}
                        className="ml-0.5 inline-block h-6 w-1.5 animate-pulse rounded-sm bg-cyan-500"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Raw Console & Line Breaks Always Kept Visible */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-md border border-border bg-muted/30 p-2.5">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span className="flex items-center gap-1">
              <Terminal className="h-3 w-3" /> Raw Captured Console
            </span>
            <span className="font-mono text-[10px]">
              {pattern.stdout.length} chars · {pattern.rawLines.length} lines
            </span>
          </div>
          <pre
            data-testid="2d-raw-console"
            className="max-h-24 overflow-auto whitespace-pre rounded border border-border/80 bg-background/90 p-2 font-mono text-xs text-foreground"
          >
            {pattern.stdout || '(empty output)'}
          </pre>
        </div>

        {showExpectedLayer && expectedOutput !== undefined && (
          <div className="rounded-md border border-dashed border-sky-500/50 bg-sky-500/5 p-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-sky-600 dark:text-sky-300">
              <span className="flex items-center gap-1">
                <CheckSquare className="h-3 w-3" /> Expected Reference Layer
              </span>
              <Badge
                variant={
                  pattern.stdout.trim() === expectedOutput.trim() ? 'success' : 'outline'
                }
                className="text-[10px]"
              >
                {pattern.stdout.trim() === expectedOutput.trim() ? 'Exact Match' : 'Differs'}
              </Badge>
            </div>
            <pre className="max-h-24 overflow-auto whitespace-pre rounded border border-sky-500/30 bg-background/90 p-2 font-mono text-xs text-foreground">
              {expectedOutput}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Default 2D Scene Renderer using clean SVG + HTML outside WebGL.
 * Retains per-view zoom/pan state, synchronizes logical selection with 3D,
 * and supports Pattern, Array, Matrix, String, Linked List, Stack/Queue/Map, Tree, Graph, Recursion, and DP.
 */
export function VisualizationStage2D({
  processed,
  registryResolution,
  expectedOutput,
}: VisualizationStage2DProps) {
  const camera2D = useVisualizationStore((s) => s.camera2D);
  const setCamera2D = useVisualizationStore((s) => s.setCamera2D);
  const selectedEntityId = useVisualizationStore((s) => s.selectedEntityId);
  const setSelectedElement = useVisualizationStore((s) => s.setSelectedElement);
  const zoomRequestDelta = useVisualizationStore((s) => s.zoomRequestDelta);
  const zoomRequestCounter = useVisualizationStore((s) => s.zoomRequestCounter);
  const resetCameraCounter = useVisualizationStore((s) => s.resetCameraCounter);
  const fitViewCounter = useVisualizationStore((s) => s.fitViewCounter);

  const [lastCounters, setLastCounters] = useState({
    zoom: zoomRequestCounter,
    reset: resetCameraCounter,
    fit: fitViewCounter,
  });

  useEffect(() => {
    if (zoomRequestCounter !== lastCounters.zoom) {
      setLastCounters((p) => ({ ...p, zoom: zoomRequestCounter }));
      const nextScale = Math.max(0.6, Math.min(2.0, Number((camera2D.scale + zoomRequestDelta * 0.15).toFixed(2))));
      setCamera2D({ ...camera2D, scale: nextScale });
    } else if (resetCameraCounter !== lastCounters.reset || fitViewCounter !== lastCounters.fit) {
      setLastCounters((p) => ({ ...p, reset: resetCameraCounter, fit: fitViewCounter }));
      setCamera2D({ scale: 1, offsetX: 0, offsetY: 0 });
    }
  }, [
    camera2D,
    fitViewCounter,
    lastCounters.fit,
    lastCounters.reset,
    lastCounters.zoom,
    resetCameraCounter,
    setCamera2D,
    zoomRequestCounter,
    zoomRequestDelta,
  ]);

  const handleSelectEntity = (id: string, details: Record<string, unknown>) => {
    setSelectedElement({
      id,
      label: id,
      kind: '2d-entity',
      details,
    });
  };

  const renderSpecialized2D = () => {
    if (!processed || !registryResolution) {
      return (
        <Pattern2DGrid
          pattern={{
            cells: [],
            rawLines: [],
            rows: 0,
            cols: 0,
            cursorRow: 0,
            cursorCol: 0,
            rawCursorRow: 0,
            rawCursorCol: 0,
            justNewlined: false,
            hasAnyOutputEvent: false,
            stdout: '',
            latestWrite: null,
          }}
          expectedOutput={expectedOutput}
        />
      );
    }

    const mod = registryResolution.activeModule;
    const panels = registryResolution.panels2D;
    const nodes: React.ReactNode[] = [];

    if (mod === 'pattern') {
      nodes.push(
        <Pattern2DGrid
          key="pattern-2d"
          pattern={processed.pattern}
          expectedOutput={expectedOutput}
        />,
      );
    } else {
      for (const panel of panels) {
        if (panel.id === 'array-sequence') {
          const vm = panel.viewModel as { arrays: ArraySequenceViewItem[] };
          nodes.push(
            <ArrayVisualizerPanel
              key={panel.id}
              arrays={vm.arrays}
              selectedEntityId={selectedEntityId}
              onSelectEntity={handleSelectEntity}
            />,
          );
        } else if (panel.id === 'matrix-grid') {
          const vm = panel.viewModel as { matrices: MatrixGridViewItem[] };
          nodes.push(
            <MatrixVisualizerPanel
              key={panel.id}
              matrices={vm.matrices}
              selectedEntityId={selectedEntityId}
              onSelectEntity={handleSelectEntity}
            />,
          );
        } else if (panel.id === 'string-tiles') {
          const vm = panel.viewModel as { strings: StringTileViewItem[] };
          nodes.push(<StringVisualizerPanel key={panel.id} strings={vm.strings} />);
        } else if (panel.id === 'object-graph-linked') {
          const vm = panel.viewModel as ObjectGraphViewModel;
          nodes.push(<ObjectGraphPanel key={panel.id} vm={vm} />);
        } else if (panel.id === 'collection-structures') {
          const vm = panel.viewModel as { collections: CollectionViewItem[] };
          nodes.push(<CollectionsPanel key={panel.id} collections={vm.collections} />);
        } else if (panel.id === 'tree-heap') {
          const vm = panel.viewModel as { trees: BinaryTreeViewItem[] };
          nodes.push(<TreeHeapPanel key={panel.id} trees={vm.trees} />);
        } else if (panel.id === 'graph-traversal') {
          const vm = panel.viewModel as GraphViewModel;
          nodes.push(<GraphCytoscapePanel key={panel.id} vm={vm} />);
        } else if (panel.id === 'recursion-call-tree') {
          const vm = panel.viewModel as { nodes: CallTreeNode[]; activeCallIds: string[] };
          nodes.push(
            <RecursionCallTreePanel
              key={panel.id}
              nodes={vm.nodes}
              activeCallIds={vm.activeCallIds}
            />,
          );
        } else if (panel.id === 'dp-table') {
          const vm = panel.viewModel as { tables: DpTableViewItem[] };
          nodes.push(<DpTablePanel key={panel.id} tables={vm.tables} />);
        } else if (panel.id === 'backtracking-board') {
          const vm = panel.viewModel as { boards: BacktrackingBoardViewItem[] };
          nodes.push(<BacktrackingBoardPanel key={panel.id} boards={vm.boards} />);
        } else if (panel.id === 'dsu-forest') {
          const vm = panel.viewModel as DsuForestViewModel;
          nodes.push(<DsuForestPanel key={panel.id} vm={vm} />);
        } else if (panel.id === 'segment-fenwick') {
          const vm = panel.viewModel as { trees: SegmentFenwickViewItem[] };
          nodes.push(<SegmentFenwickPanel key={panel.id} trees={vm.trees} />);
        } else if (panel.id === 'trie-prefix-tree') {
          const vm = panel.viewModel as TrieViewModel;
          nodes.push(<TriePanel key={panel.id} vm={vm} />);
        } else if (panel.id === 'bit-manipulation') {
          const vm = panel.viewModel as { ops: BitOpRecord[] };
          nodes.push(<BitManipulationPanel key={panel.id} ops={vm.ops} />);
        }
      }

      if (nodes.length === 0) {
        nodes.push(
          <Pattern2DGrid
            key="generic-pattern"
            pattern={processed.pattern}
            expectedOutput={expectedOutput}
          />,
        );
      } else if (processed.pattern.hasAnyOutputEvent) {
        nodes.push(
          <div key="inline-stdout" className="rounded-md border border-border bg-muted/25 p-2.5">
            <div className="mb-1 text-[11px] font-medium text-muted-foreground">
              Console Output at Step {processed.snapshot.index + 1}
            </div>
            <pre className="max-h-20 overflow-auto whitespace-pre rounded border border-border bg-background/80 p-2 font-mono text-xs text-foreground">
              {processed.pattern.stdout}
            </pre>
          </div>,
        );
      }
    }

    return <div className="space-y-3">{nodes}</div>;
  };

  return (
    <div className="flex h-full min-h-[280px] flex-col rounded-xl border border-border bg-card/90 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/30 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-background font-mono text-[10px]">
            2D Scene
          </Badge>
          {registryResolution && (
            <span className="font-medium capitalize text-muted-foreground">
              {registryResolution.activeModule.replace('-', ' ')}
            </span>
          )}
          {selectedEntityId && (
            <Badge variant="secondary" className="font-mono text-[10px]">
              Selected: {selectedEntityId}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            aria-label="Zoom out 2D scene"
            onClick={() =>
              setCamera2D({
                ...camera2D,
                scale: Math.max(0.6, Number((camera2D.scale - 0.15).toFixed(2))),
              })
            }
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <span className="w-10 text-center font-mono text-[10px] tabular-nums text-muted-foreground">
            {Math.round(camera2D.scale * 100)}%
          </span>
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            aria-label="Zoom in 2D scene"
            onClick={() =>
              setCamera2D({
                ...camera2D,
                scale: Math.min(2.0, Number((camera2D.scale + 0.15).toFixed(2))),
              })
            }
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-6 w-6"
            aria-label="Reset 2D zoom"
            onClick={() => setCamera2D({ scale: 1, offsetX: 0, offsetY: 0 })}
          >
            <RotateCcw className="h-3 w-3" />
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3">
        <div
          style={{
            transform: `scale(${camera2D.scale})`,
            transformOrigin: 'top left',
            width: camera2D.scale < 1 ? `${Math.round(100 / camera2D.scale)}%` : '100%',
          }}
        >
          {renderSpecialized2D()}
        </div>
      </div>
    </div>
  );
}
