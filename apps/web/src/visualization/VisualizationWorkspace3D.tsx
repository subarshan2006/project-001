import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { ExecutionTraceDocument } from '@codelens/trace-schema';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { VisualizationStage2D } from './components/VisualizationStage2D';
import { CameraControls } from './controls/CameraControls';
import { ExecutionTimeline } from './controls/ExecutionTimeline';
import { PlaybackControls } from './controls/PlaybackControls';
import { processStepView } from './core/EventProcessor';
import { resolveActiveVisualization } from './core/VisualizationRegistry';
import { AccessibleInspectorPanel } from './panels/AccessibleInspectorPanel';
import { ConditionPanel } from './panels/ConditionPanel';
import { ExplanationPanel } from './panels/ExplanationPanel';
import { VariablePanel } from './panels/VariablePanel';
import { useExecutionStore } from './store/executionStore';
import { useVisualizationStore } from './store/visualizationStore';
import type { ViewDimensionMode, VisualizerModuleId } from './types/visualization.types';

// Rule 4 & V46: Lazy-load React Three Fiber + Three.js 3D scene only when user selects 3D mode
const LazyScene3D = lazy(() => import('./scene/LazyScene3D'));

class Lazy3DErrorBoundary extends Component<
  { onFail: (reason: string) => void; fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    this.props.onFail(error.message || '3D scene failed to initialize');
  }

  override render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface VisualizationWorkspace3DProps {
  traceDoc: ExecutionTraceDocument | null;
  onActiveLineChange: (line: number | null) => void;
  onPreviousLineChange?: (line: number | null) => void;
  expectedOutput?: string;
  isStale?: boolean;
  isDark?: boolean;
  isSimulating?: boolean;
  partialSimulation?: boolean;
  repairs?: string[];
  breakpoints?: number[];
  onSimulate?: () => void;
  onStopActiveExecution?: () => void;
}

/**
 * Interactive 2D & Lazy-3D Code Execution Visualization Studio.
 * - Default 2D SVG/HTML renderer with virtualized large arrays and faithful whitespace grid
 * - On-demand lazy-loaded React Three Fiber 3D scene
 * - Central elapsed-time playback clock with generation cancellation and visibility pause
 * - Accessible HTML value table, event timeline, and polite live announcements outside WebGL
 */
export function VisualizationWorkspace3D({
  traceDoc,
  onActiveLineChange,
  onPreviousLineChange,
  expectedOutput,
  isStale = false,
  isDark = true,
  isSimulating = false,
  partialSimulation = false,
  repairs = [],
  breakpoints = [],
  onSimulate,
  onStopActiveExecution,
}: VisualizationWorkspace3DProps) {
  const player = useExecutionStore((s) => s.player);
  const stepIndex = useExecutionStore((s) => s.stepIndex);
  const actionInProgress = useExecutionStore((s) => s.actionInProgress);
  const ingestReport = useExecutionStore((s) => s.ingestReport);
  const playbackStatus = useExecutionStore((s) => s.playbackStatus);
  const playbackSpeed = useExecutionStore((s) => s.playbackSpeed);
  const loadTrace = useExecutionStore((s) => s.loadTrace);
  const invalidateTrace = useExecutionStore((s) => s.invalidateTrace);
  const setStepIndex = useExecutionStore((s) => s.setStepIndex);
  const tickClock = useExecutionStore((s) => s.tickClock);
  const nextStep = useExecutionStore((s) => s.nextStep);
  const prevStep = useExecutionStore((s) => s.prevStep);
  const restart = useExecutionStore((s) => s.restart);
  const play = useExecutionStore((s) => s.play);
  const pause = useExecutionStore((s) => s.pause);
  const setPlaybackSpeed = useExecutionStore((s) => s.setPlaybackSpeed);

  const viewMode = useVisualizationStore((s) => s.viewMode);
  const setViewMode = useVisualizationStore((s) => s.setViewMode);
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const isFullscreen = useVisualizationStore((s) => s.isFullscreen);
  const toggleFullscreen = useVisualizationStore((s) => s.toggleFullscreen);
  const manualVisualizer = useVisualizationStore((s) => s.manualVisualizer);
  const setManualVisualizer = useVisualizationStore((s) => s.setManualVisualizer);
  const webglErrorReason = useVisualizationStore((s) => s.webglErrorReason);
  const setWebglSupported = useVisualizationStore((s) => s.setWebglSupported);
  const retry3D = useVisualizationStore((s) => s.retry3D);

  const [showInspector, setShowInspector] = useState(true);
  const lastClockRef = useRef<number | null>(null);

  // Sync incoming trace document cleanly by executionId + attemptId
  useEffect(() => {
    loadTrace(traceDoc);
  }, [loadTrace, traceDoc]);

  useEffect(() => {
    if (isStale) {
      invalidateTrace('Code or input modified');
    }
  }, [invalidateTrace, isStale]);

  // V27: Pause local playback when tab becomes hidden and reset clock anchor
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        pause();
        lastClockRef.current = null;
      } else {
        lastClockRef.current = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [pause]);

  // Rule 5 & V26: Central elapsed-time clock driven by requestAnimationFrame
  useEffect(() => {
    if (playbackStatus !== 'playing') {
      lastClockRef.current = null;
      return;
    }

    let rafId = 0;
    lastClockRef.current = performance.now();

    const frame = (now: number) => {
      const prev = lastClockRef.current ?? now;
      // Clamp elapsed delta to avoid huge jumps after brief main-thread stalls
      const deltaMs = Math.min(120, Math.max(0, now - prev));
      lastClockRef.current = now;
      tickClock(deltaMs, breakpoints, reducedMotion);
      if (useExecutionStore.getState().playbackStatus === 'playing') {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [breakpoints, playbackStatus, reducedMotion, tickClock]);

  const totalSteps = player?.reconstructor.totalSteps ?? 0;
  const timelineEntries = useMemo(
    () => (player ? player.reconstructor.getTimelineEntries() : []),
    [player],
  );

  const processed = useMemo(() => {
    if (!player || totalSteps === 0) return null;
    const snap = player.reconstructor.getSnapshotAt(stepIndex);
    return processStepView(snap, player.reconstructor.orderedEvents, stepIndex);
  }, [player, stepIndex, totalSteps]);

  useEffect(() => {
    onActiveLineChange(processed?.currentLine ?? null);
    onPreviousLineChange?.(processed?.previousLine ?? null);
  }, [onActiveLineChange, onPreviousLineChange, processed?.currentLine, processed?.previousLine]);

  // V44: Keyboard shortcuts for replay strictly outside Monaco Editor and form inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.closest('.monaco-editor') ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (totalSteps === 0) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevStep();
      } else if (e.key === 'Home') {
        e.preventDefault();
        restart();
      } else if (e.key === 'End') {
        e.preventDefault();
        setStepIndex(totalSteps - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextStep, prevStep, restart, setStepIndex, totalSteps]);

  // Rule 6 & V23: On 2D <-> 3D mode switch, settle target step once, pause playback,
  // and keep the exact state, selection, output, and run/attempt IDs without re-executing.
  const handleSwitchViewMode = useCallback(
    (nextMode: ViewDimensionMode) => {
      pause();
      setViewMode(nextMode);
    },
    [pause, setViewMode],
  );

  const registryResolution = useMemo(() => {
    if (!processed) return null;
    return resolveActiveVisualization(processed.snapshot, processed.pattern, manualVisualizer);
  }, [manualVisualizer, processed]);

  const stage2D = (
    <VisualizationStage2D
      processed={processed}
      registryResolution={registryResolution}
      expectedOutput={expectedOutput}
    />
  );

  const gridRows = Math.max(4, processed?.pattern.rows ?? 4);
  const gridCols = Math.max(4, processed?.pattern.cols ?? 4);

  const coverageVariant =
    ingestReport?.coverageStatus === 'complete'
      ? 'success'
      : ingestReport?.coverageStatus === 'truncated' || ingestReport?.coverageStatus === 'incomplete'
        ? 'warning'
        : 'outline';

  return (
    <div
      className={`flex h-full flex-col gap-2.5 overflow-auto p-3 ${
        isFullscreen ? 'fixed inset-0 z-50 bg-background p-4' : 'bg-muted/20 text-foreground'
      }`}
    >
      {/* Top Playback + Camera + Mode Switch Toolbar */}
      <div className="space-y-2 rounded-xl border border-border bg-card p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PlaybackControls
            hasTrace={totalSteps > 0}
            stepIndex={stepIndex}
            totalSteps={totalSteps}
            status={playbackStatus}
            speed={playbackSpeed}
            isSimulating={isSimulating}
            onSimulate={onSimulate}
            onPlayPause={() => (playbackStatus === 'playing' ? pause() : play())}
            onPrev={prevStep}
            onNext={nextStep}
            onRestart={restart}
            onJumpToStep={setStepIndex}
            onStopExecution={onStopActiveExecution}
            onSpeedChange={setPlaybackSpeed}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {registryResolution && (
              <select
                aria-label="Visualizer module"
                value={manualVisualizer}
                onChange={(e) => setManualVisualizer(e.target.value as VisualizerModuleId)}
                className="h-7 rounded-md border border-input bg-background px-1.5 text-xs text-foreground"
              >
                <option value="auto">Auto ({registryResolution.activeModule})</option>
                {registryResolution.availableModules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                    {m.supported ? '' : ' (N/A)'}
                  </option>
                ))}
              </select>
            )}
            <CameraControls
              onSwitchViewMode={handleSwitchViewMode}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
            />
          </div>
        </div>

        {/* Trace Identity & Coverage Status Bar (Rule 1) */}
        {traceDoc && ingestReport && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-[10px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={coverageVariant} className="text-[10px] capitalize">
                Coverage: {isStale ? 'stale' : ingestReport.coverageStatus}
              </Badge>
              <span className="font-mono">Run: {ingestReport.executionId.slice(0, 12)}</span>
              {ingestReport.attemptId && (
                <span className="font-mono">Attempt: {ingestReport.attemptId.slice(0, 8)}</span>
              )}
              <span className="font-mono">Schema v{ingestReport.schemaVersion}</span>
            </div>
            {ingestReport.hasSequenceGap && (
              <span className="font-mono text-amber-600 dark:text-amber-400">
                Missing steps: {ingestReport.missingSteps.slice(0, 6).join(', ')}
              </span>
            )}
          </div>
        )}

        <ExecutionTimeline
          stepIndex={stepIndex}
          totalSteps={totalSteps}
          currentLine={processed?.currentLine ?? null}
          eventName={processed?.snapshot.activeEvent?.event ?? ''}
          actionInProgress={actionInProgress}
          entries={timelineEntries}
          onJumpToStep={setStepIndex}
        />
      </div>

      {/* Warnings: stale / partial / truncated / gap / WebGL fallback */}
      {isStale && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          <strong>Outdated Trace:</strong> Code or input changed since this simulation ran. Click{' '}
          <strong>Simulate</strong> or <strong>Visualize</strong> to refresh.
        </div>
      )}

      {traceDoc?.truncated && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          {traceDoc.truncationReason ?? 'Execution reached safety step budget.'}
        </div>
      )}

      {partialSimulation && repairs.length > 0 && (
        <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-800 dark:text-sky-200">
          <strong>Partial Simulation:</strong> {repairs.join('; ')}
        </div>
      )}

      {webglErrorReason && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>3D unavailable:</strong> {webglErrorReason} — continuing smoothly in 2D.
            </span>
          </span>
          <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={retry3D}>
            <RefreshCw className="mr-1 h-3 w-3" /> Retry 3D
          </Button>
        </div>
      )}

      {registryResolution?.validationMessage && (
        <div className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          {registryResolution.validationMessage}
        </div>
      )}

      {/* Floating Live Variable Cards */}
      <VariablePanel
        variables={processed?.variables ?? []}
        speed={playbackSpeed}
        reducedMotion={reducedMotion}
      />

      {/* Single Active Scene: Default 2D (SVG+HTML) or Lazy-Loaded 3D (R3F) */}
      <div className="min-h-[290px] flex-1">
        {viewMode === '3d' ? (
          <Lazy3DErrorBoundary
            onFail={(reason) => setWebglSupported(false, reason)}
            fallback={stage2D}
          >
            <Suspense
              fallback={
                <div className="space-y-2">
                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-700 dark:text-sky-200">
                    Loading 3D renderer module... keeping 2D scene interactive.
                  </div>
                  {stage2D}
                </div>
              }
            >
              <LazyScene3D
                processed={processed}
                registryResolution={registryResolution}
                rows={gridRows}
                cols={gridCols}
                speed={playbackSpeed}
                isDark={isDark}
                fallback2D={stage2D}
              />
            </Suspense>
          </Lazy3DErrorBoundary>
        ) : (
          stage2D
        )}
      </div>

      {/* Step Explanation + Condition Evaluation */}
      <ExplanationPanel
        explanation={
          processed?.explanation ??
          'Click Simulate or Visualize to step through real code execution.'
        }
        iterationText={processed?.currentIterationText ?? '—'}
        stepStatus={playbackStatus}
      />

      <ConditionPanel
        conditions={processed?.conditions ?? []}
        speed={playbackSpeed}
        reducedMotion={reducedMotion}
      />

      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <button
          type="button"
          onClick={() => setShowInspector((v) => !v)}
          className="font-medium underline underline-offset-2 hover:text-primary"
        >
          {showInspector
            ? 'Hide Accessible Inspector (Table, Events & Console)'
            : 'Show Accessible Inspector (Table, Events & Console)'}
        </button>
        <span className="font-mono text-[10px]">
          Shortcuts: ←/→ Step · Home/End Jump
        </span>
      </div>

      {showInspector && processed && (
        <AccessibleInspectorPanel
          variables={processed.variables}
          snapshot={processed.snapshot}
          entries={timelineEntries}
          stepIndex={stepIndex}
          stepSummary={processed.stepSummary}
          playbackStatus={playbackStatus}
          stdout={processed.pattern.stdout}
          onJumpToStep={setStepIndex}
        />
      )}
    </div>
  );
}
