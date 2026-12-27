import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Cpu, RotateCcw } from 'lucide-react';
import { SceneCamera } from './SceneCamera';
import { SceneEnvironment } from './SceneEnvironment';
import { SceneLighting } from './SceneLighting';
import { useExecutionStore } from '../store/executionStore';
import { useVisualizationStore } from '../store/visualizationStore';
import type { PlaybackSpeed } from '../types/execution.types';

function detectWebglSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; onError?: (err: Error) => void; children: ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    this.props.onError?.(error);
  }

  override render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface VisualizationCanvasProps {
  rows: number;
  cols: number;
  speed: PlaybackSpeed;
  isDark?: boolean;
  fallback2D: ReactNode;
  children: ReactNode;
}

/**
 * Lazy-loaded WebGL 3D Visualization Canvas with on-demand idle rendering (V40),
 * WebGL context-loss recovery (V21), low-power quality scaling (V42), and HUD inspector.
 */
export function VisualizationCanvas({
  rows,
  cols,
  speed,
  isDark = true,
  fallback2D,
  children,
}: VisualizationCanvasProps) {
  const webglSupported = useVisualizationStore((s) => s.webglSupported);
  const setWebglSupported = useVisualizationStore((s) => s.setWebglSupported);
  const hoveredElement = useVisualizationStore((s) => s.hoveredElement);
  const selectedElement = useVisualizationStore((s) => s.selectedElement);
  const setSelectedElement = useVisualizationStore((s) => s.setSelectedElement);
  const qualityMode = useVisualizationStore((s) => s.qualityMode);
  const setQualityMode = useVisualizationStore((s) => s.setQualityMode);
  const triggerResetCamera = useVisualizationStore((s) => s.triggerResetCamera);
  const retry3DCounter = useVisualizationStore((s) => s.retry3DCounter);

  const playbackStatus = useExecutionStore((s) => s.playbackStatus);
  const stepIndex = useExecutionStore((s) => s.stepIndex);
  const [lowPowerActive, setLowPowerActive] = useState(false);

  const canvasElRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const supported = detectWebglSupport();
    if (!supported) {
      setWebglSupported(false, 'WebGL is unavailable in this browser or device');
    }
  }, [retry3DCounter, setWebglSupported]);

  useEffect(() => {
    setLowPowerActive(qualityMode === 'low');
  }, [qualityMode]);

  useEffect(() => {
    const el = canvasElRef.current;
    if (!el) return;
    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglSupported(false, 'WebGL graphics context was lost; switched to 2D safely.');
    };
    const onRestored = () => {
      setWebglSupported(true, null);
    };
    el.addEventListener('webglcontextlost', onLost);
    el.addEventListener('webglcontextrestored', onRestored);
    return () => {
      el.removeEventListener('webglcontextlost', onLost);
      el.removeEventListener('webglcontextrestored', onRestored);
    };
  }, [retry3DCounter, setWebglSupported]);

  if (!webglSupported) {
    return <>{fallback2D}</>;
  }

  // V40: When paused and settled, use 'demand' frameloop so GPU loop is idle
  const isAnimating = playbackStatus === 'playing';
  const dprRange: [number, number] = lowPowerActive ? [1, 1] : [1, 2];

  return (
    <div
      key={`canvas-3d-${retry3DCounter}-${stepIndex >= 0 ? 'ready' : 'idle'}`}
      className="relative h-full min-h-[300px] w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <CanvasErrorBoundary
        fallback={fallback2D}
        onError={(err) => setWebglSupported(false, err.message)}
      >
        <Canvas
          shadows={!lowPowerActive}
          dpr={dprRange}
          frameloop={isAnimating ? 'always' : 'demand'}
          gl={{
            antialias: !lowPowerActive,
            powerPreference: lowPowerActive ? 'low-power' : 'high-performance',
          }}
          onCreated={({ gl }) => {
            canvasElRef.current = gl.domElement;
          }}
        >
          <SceneEnvironment isDark={isDark} />
          <SceneLighting isDark={isDark} enableShadows={!lowPowerActive} />
          <SceneCamera rows={rows} cols={cols} speed={speed} />
          <Suspense fallback={null}>{children}</Suspense>
        </Canvas>
      </CanvasErrorBoundary>

      {/* Top-right HUD: Front View reset + Quality / Low-Power toggle (V15, V16, V42) */}
      <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={triggerResetCamera}
          className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-card/90 px-2 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur transition-colors hover:bg-accent"
          title="Reset to front reading view"
        >
          <RotateCcw className="h-3 w-3" /> Front View
        </button>
        <button
          type="button"
          onClick={() => setQualityMode(lowPowerActive ? 'high' : 'low')}
          className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-card/90 px-2 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur transition-colors hover:bg-accent"
          title="Toggle simplified low-power rendering"
        >
          <Cpu className="h-3 w-3" /> {lowPowerActive ? 'Simplified 3D' : 'High Quality'}
        </button>
      </div>

      {/* Axis orientation pill (V16) */}
      <div className="pointer-events-none absolute left-3 top-3 rounded border border-border/70 bg-card/85 px-2 py-0.5 font-mono text-[10px] text-muted-foreground backdrop-blur">
        Cols → X · Rows ↓ Y
      </div>

      {(hoveredElement || selectedElement) && (
        <div className="pointer-events-auto absolute bottom-3 left-3 max-w-xs rounded-lg border border-border bg-card/95 px-3 py-2 text-[11px] text-foreground shadow-lg backdrop-blur">
          <div className="flex items-center justify-between gap-2 font-semibold">
            <span>
              {(selectedElement ?? hoveredElement)?.kind}:{' '}
              {(selectedElement ?? hoveredElement)?.label}
            </span>
            {selectedElement && (
              <button
                type="button"
                onClick={() => setSelectedElement(null)}
                className="text-[10px] text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
            )}
          </div>
          <pre className="mt-1 overflow-x-auto font-mono text-[10px] text-muted-foreground">
            {JSON.stringify((selectedElement ?? hoveredElement)?.details, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export default VisualizationCanvas;
