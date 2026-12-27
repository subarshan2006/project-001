import type { ExecutionTraceDocument, PlaybackSpeed } from '../types/execution.types';
import { computeAutoplayStepDelayMs } from './AnimationEngine';
import { StateReconstructor } from './StateReconstructor';

/**
 * Deterministic playback controller tracking step index clamping, checkpoint steps,
 * breakpoint stops, and playback-speed-aware timer delays.
 */
export class TracePlayer {
  readonly reconstructor: StateReconstructor;

  constructor(traceDoc: ExecutionTraceDocument) {
    this.reconstructor = new StateReconstructor(traceDoc);
  }

  clampIndex(index: number): number {
    const max = Math.max(0, this.reconstructor.totalSteps - 1);
    return Math.max(0, Math.min(max, index));
  }

  nextIndex(currentIndex: number): number {
    return this.clampIndex(currentIndex + 1);
  }

  prevIndex(currentIndex: number): number {
    return this.clampIndex(currentIndex - 1);
  }

  isAtEnd(index: number): boolean {
    return this.reconstructor.totalSteps === 0 || index >= this.reconstructor.totalSteps - 1;
  }

  shouldPauseForBreakpoint(nextIndex: number, breakpoints: readonly number[]): boolean {
    if (breakpoints.length === 0) return false;
    const evt = this.reconstructor.orderedEvents[nextIndex];
    if (!evt) return false;
    return breakpoints.includes(evt.source.line);
  }

  getStepDelayMs(currentIndex: number, speed: PlaybackSpeed, reducedMotion: boolean): number {
    const nextEvt = this.reconstructor.orderedEvents[currentIndex + 1];
    const hasOutputBlock = Boolean(nextEvt?.outputDelta && nextEvt.outputDelta !== '\n');
    return computeAutoplayStepDelayMs(speed, reducedMotion, hasOutputBlock);
  }
}
