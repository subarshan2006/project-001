import {
  Box,
  Compass,
  Crosshair,
  Layers,
  Maximize2,
  Minimize2,
  RotateCw,
  Scan,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVisualizationStore } from '../store/visualizationStore';
import type { ViewDimensionMode } from '../types/visualization.types';

export function CameraControls({
  onSwitchViewMode,
  onToggleFullscreen,
  isFullscreen,
}: {
  onSwitchViewMode?: (mode: ViewDimensionMode) => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
}) {
  const viewMode = useVisualizationStore((s) => s.viewMode);
  const setViewMode = useVisualizationStore((s) => s.setViewMode);
  const cameraMode = useVisualizationStore((s) => s.cameraMode);
  const toggleCameraMode = useVisualizationStore((s) => s.toggleCameraMode);
  const followActive = useVisualizationStore((s) => s.followActive);
  const setFollowActive = useVisualizationStore((s) => s.setFollowActive);
  const reducedMotion = useVisualizationStore((s) => s.reducedMotion);
  const setReducedMotion = useVisualizationStore((s) => s.setReducedMotion);
  const triggerResetCamera = useVisualizationStore((s) => s.triggerResetCamera);
  const triggerFitView = useVisualizationStore((s) => s.triggerFitView);
  const triggerZoom = useVisualizationStore((s) => s.triggerZoom);

  const handleModeSelect = (nextMode: ViewDimensionMode) => {
    if (nextMode === viewMode) return;
    if (onSwitchViewMode) {
      onSwitchViewMode(nextMode);
    } else {
      setViewMode(nextMode);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* Segmented 2D / 3D Scene Switcher */}
      <div
        role="group"
        aria-label="Visualization dimension mode"
        className="inline-flex items-center rounded-md border border-border bg-muted/60 p-0.5"
      >
        <button
          type="button"
          aria-pressed={viewMode === '2d'}
          onClick={() => handleModeSelect('2d')}
          className={`inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            viewMode === '2d'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Layers className="h-3 w-3" />
          2D
        </button>
        <button
          type="button"
          aria-pressed={viewMode === '3d'}
          onClick={() => handleModeSelect('3d')}
          className={`inline-flex h-6 items-center gap-1 rounded px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            viewMode === '3d'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Box className="h-3 w-3" />
          3D
        </button>
      </div>

      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2 text-[11px]"
        onClick={triggerFitView}
        title="Fit visualization bounds to viewport"
      >
        <Scan className="mr-1 h-3 w-3" />
        Fit
      </Button>

      <Button
        size="sm"
        variant={followActive ? 'secondary' : 'outline'}
        className="h-7 px-2 text-[11px]"
        onClick={() => setFollowActive(!followActive)}
        title="Follow active element or step automatically"
      >
        <Crosshair className="mr-1 h-3 w-3" />
        Follow {followActive ? 'On' : 'Off'}
      </Button>

      {viewMode === '3d' && (
        <>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={toggleCameraMode}
            title="Switch Orthographic / Perspective camera"
          >
            <Compass className="mr-1 h-3 w-3" />
            {cameraMode === 'orthographic' ? 'Ortho' : 'Persp'}
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7"
            aria-label="Zoom in 3D"
            title="Zoom in"
            onClick={() => triggerZoom(1)}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7"
            aria-label="Zoom out 3D"
            title="Zoom out"
            onClick={() => triggerZoom(-1)}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7"
            aria-label="Reset 3D camera"
            title="Reset camera"
            onClick={triggerResetCamera}
          >
            <RotateCw className="h-3.5 w-3.5" />
          </Button>
        </>
      )}

      <Button
        size="sm"
        variant={reducedMotion ? 'secondary' : 'outline'}
        className="h-7 px-2 text-[11px]"
        onClick={() => setReducedMotion(!reducedMotion)}
        title="Toggle reduced motion (instant transitions)"
      >
        <SlidersHorizontal className="mr-1 h-3 w-3" />
        {reducedMotion ? 'Reduced Motion' : 'Animated'}
      </Button>

      {onToggleFullscreen && (
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7"
          aria-label="Toggle visualization fullscreen"
          title="Full screen"
          onClick={onToggleFullscreen}
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </Button>
      )}
    </div>
  );
}
