import gsap from 'gsap';
import type { PlaybackSpeed } from '../types/execution.types';
import { VIZ_TIMING_MS } from '../types/visualization.types';

export type AnimationTimingKey = keyof typeof VIZ_TIMING_MS;

/**
 * Computes playback-speed-scaled animation duration in seconds for GSAP.
 * When reducedMotion is true, returns 0 for instant, accessible transitions.
 */
export function scaleDurationSeconds(
  key: AnimationTimingKey,
  speed: PlaybackSpeed,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 0;
  const baseMs = VIZ_TIMING_MS[key];
  const clampedMs = Math.max(45, Math.min(1800, baseMs / Math.max(0.25, speed)));
  return clampedMs / 1000;
}

/**
 * Computes step-to-step autoplay delay so animations finish cleanly without overlapping.
 */
export function computeAutoplayStepDelayMs(
  speed: PlaybackSpeed,
  reducedMotion: boolean,
  hasOutputBlock: boolean,
): number {
  const baseMs = hasOutputBlock ? 620 : 480;
  const scaled = Math.round(baseMs / Math.max(0.25, speed));
  if (reducedMotion) {
    return Math.max(60, Math.min(scaled, 260));
  }
  return Math.max(70, scaled);
}

/**
 * Safely animates a Three.js Object3D property target while cancelling prior
 * overlapping tweens on the same target so playback changes never corrupt state.
 */
export function tweenObject3D(
  target: gsap.TweenTarget | null | undefined,
  vars: gsap.TweenVars,
  durationSeconds: number,
): gsap.core.Tween | null {
  if (!target) return null;
  gsap.killTweensOf(target);
  if (durationSeconds <= 0) {
    gsap.set(target, vars);
    return null;
  }
  return gsap.to(target, {
    ease: 'power2.out',
    overwrite: 'auto',
    ...vars,
    duration: durationSeconds,
  });
}
