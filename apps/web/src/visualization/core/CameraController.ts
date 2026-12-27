import type { PlaybackSpeed } from '../types/execution.types';
import { scaleDurationSeconds } from './AnimationEngine';

export interface SceneCameraTarget {
  position: [number, number, number];
  target: [number, number, number];
  orthoZoom: number;
}

/**
 * Computes a stable, readable elevated camera framing centered on the 2D/3D grid.
 * Keeps camera stable during normal step progression and only reframes when requested.
 */
export function computePatternCameraTarget(
  rows: number,
  cols: number,
  projection: 'orthographic' | 'perspective',
): SceneCameraTarget {
  const safeRows = Math.max(rows, 4);
  const safeCols = Math.max(cols, 4);
  const spanX = safeCols * 1.15;
  const spanY = safeRows * 1.15;
  const centerX = ((safeCols - 1) * 1.15) / 2;
  const centerY = -((safeRows - 1) * 1.15) / 2;

  if (projection === 'orthographic') {
    const orthoZoom = Math.max(32, Math.min(76, 360 / Math.max(spanX, spanY, 4.5)));
    return {
      position: [centerX + 0.6, centerY + 3.2, 11.5],
      target: [centerX, centerY, 0],
      orthoZoom,
    };
  }

  const dist = Math.max(8.5, Math.max(spanX, spanY) * 1.45);
  return {
    position: [centerX + 1.4, centerY + dist * 0.36, dist],
    target: [centerX, centerY, 0],
    orthoZoom: 55,
  };
}

export function getCameraAdjustmentDuration(speed: PlaybackSpeed, reducedMotion: boolean): number {
  return scaleDurationSeconds('cameraAdjustment', speed, reducedMotion);
}
