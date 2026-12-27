import { create } from 'zustand';
import type {
  ExecutionTraceDocument,
  PlaybackSpeed,
  PlaybackStatus,
  TraceIngestReport,
} from '../types/execution.types';
import { ingestAndValidateTrace } from '../core/EventProcessor';
import { TracePlayer } from '../core/TracePlayer';

interface ExecutionStoreState {
  traceDoc: ExecutionTraceDocument | null;
  ingestReport: TraceIngestReport | null;
  player: TracePlayer | null;
  activeExecutionId: string | null;
  activeAttemptId: string | null;
  /** Committed step currently displayed across all panels. */
  stepIndex: number;
  /** Target step during an active animated step transition. */
  targetStepIndex: number;
  /** Progress in [0, 1] for the active transition on the elapsed-time clock. */
  transitionProgress: number;
  /** Remaining duration (ms) for the current step interval, rescaled on speed change. */
  remainingStepMs: number;
  /** Total duration (ms) of the current step interval. */
  stepDurationMs: number;
  /** Monotonic generation counter to invalidate stale callbacks/timers on seek or reset. */
  generationId: number;
  /** Human-readable label of the transition currently in progress. */
  actionInProgress: string | null;
  playbackStatus: PlaybackStatus;
  playbackSpeed: PlaybackSpeed;
  staleReason: string | null;

  loadTrace: (doc: ExecutionTraceDocument | null) => void;
  invalidateTrace: (reason: string) => void;
  setStepIndex: (index: number) => void;
  advanceAutoplayStep: (index: number) => void;
  tickClock: (elapsedMs: number, breakpoints: readonly number[], reducedMotion: boolean) => void;
  nextStep: () => void;
  prevStep: () => void;
  restart: () => void;
  play: () => void;
  pause: () => void;
  stopPlayback: () => void;
  setPlaybackSpeed: (speed: PlaybackSpeed) => void;
  markCompleted: () => void;
}

export const useExecutionStore = create<ExecutionStoreState>((set, get) => ({
  traceDoc: null,
  ingestReport: null,
  player: null,
  activeExecutionId: null,
  activeAttemptId: null,
  stepIndex: 0,
  targetStepIndex: 0,
  transitionProgress: 1,
  remainingStepMs: 0,
  stepDurationMs: 0,
  generationId: 0,
  actionInProgress: null,
  playbackStatus: 'idle',
  playbackSpeed: 1,
  staleReason: null,

  loadTrace: (doc) => {
    const nextGen = get().generationId + 1;
    if (!doc) {
      set({
        traceDoc: null,
        ingestReport: null,
        player: null,
        activeExecutionId: null,
        activeAttemptId: null,
        stepIndex: 0,
        targetStepIndex: 0,
        transitionProgress: 1,
        remainingStepMs: 0,
        stepDurationMs: 0,
        generationId: nextGen,
        actionInProgress: null,
        playbackStatus: 'idle',
        staleReason: null,
      });
      return;
    }

    const ingested = ingestAndValidateTrace(doc);
    const validated = ingested.doc ?? doc;
    // Isolate traces strictly by executionId + attemptId; discard any prior playback state
    const player = new TracePlayer(validated);
    set({
      traceDoc: validated,
      ingestReport: ingested.report,
      player,
      activeExecutionId: validated.executionId,
      activeAttemptId: validated.attemptId ?? null,
      stepIndex: 0,
      targetStepIndex: 0,
      transitionProgress: 1,
      remainingStepMs: 0,
      stepDurationMs: 0,
      generationId: nextGen,
      actionInProgress: null,
      playbackStatus: 'paused',
      staleReason: null,
    });
  },

  invalidateTrace: (reason) => {
    set((s) => ({
      playbackStatus: 'paused',
      staleReason: reason,
      generationId: s.generationId + 1,
      actionInProgress: null,
      transitionProgress: 1,
    }));
  },

  setStepIndex: (index) => {
    const { player, generationId } = get();
    if (!player) return;
    const clamped = player.clampIndex(index);
    // Seek cancels any unfinished animation and renders requested step immediately
    set({
      stepIndex: clamped,
      targetStepIndex: clamped,
      transitionProgress: 1,
      remainingStepMs: 0,
      stepDurationMs: 0,
      generationId: generationId + 1,
      actionInProgress: null,
      playbackStatus: player.isAtEnd(clamped) ? 'completed' : 'paused',
    });
  },

  advanceAutoplayStep: (index) => {
    const { player } = get();
    if (!player) return;
    const clamped = player.clampIndex(index);
    set({
      stepIndex: clamped,
      targetStepIndex: clamped,
      transitionProgress: 1,
      actionInProgress: null,
      playbackStatus: player.isAtEnd(clamped) ? 'completed' : 'playing',
    });
  },

  tickClock: (elapsedMs, breakpoints, reducedMotion) => {
    const state = get();
    if (state.playbackStatus !== 'playing' || !state.player || state.player.reconstructor.totalSteps === 0) {
      return;
    }

    const { player, stepIndex, playbackSpeed, generationId } = state;
    if (player.isAtEnd(stepIndex)) {
      set({
        playbackStatus: 'completed',
        transitionProgress: 1,
        remainingStepMs: 0,
        actionInProgress: null,
      });
      return;
    }

    const totalForStep =
      state.stepDurationMs > 0
        ? state.stepDurationMs
        : player.getStepDelayMs(stepIndex, playbackSpeed, reducedMotion);
    const remaining =
      state.remainingStepMs > 0 ? state.remainingStepMs - elapsedMs : totalForStep - elapsedMs;

    const nextIdx = player.nextIndex(stepIndex);
    const nextEvt = player.reconstructor.orderedEvents[nextIdx];
    const nextLabel = nextEvt ? `Stepping to L${nextEvt.source.line} (${nextEvt.event})` : null;

    if (remaining > 0) {
      const progress = Math.max(0, Math.min(1, 1 - remaining / Math.max(1, totalForStep)));
      set({
        targetStepIndex: nextIdx,
        remainingStepMs: remaining,
        stepDurationMs: totalForStep,
        transitionProgress: progress,
        actionInProgress: nextLabel,
      });
      return;
    }

    // Stale generation guard before committing step
    if (get().generationId !== generationId) return;

    const hitBreakpoint = player.shouldPauseForBreakpoint(nextIdx, breakpoints);
    const atEnd = player.isAtEnd(nextIdx);
    const followingDelay = atEnd
      ? 0
      : player.getStepDelayMs(nextIdx, playbackSpeed, reducedMotion);

    set({
      stepIndex: nextIdx,
      targetStepIndex: nextIdx,
      transitionProgress: 1,
      remainingStepMs: followingDelay,
      stepDurationMs: followingDelay,
      actionInProgress: hitBreakpoint || atEnd ? null : nextLabel,
      playbackStatus: hitBreakpoint ? 'paused' : atEnd ? 'completed' : 'playing',
    });
  },

  nextStep: () => {
    const { player, stepIndex, generationId } = get();
    if (!player) return;
    const next = player.nextIndex(stepIndex);
    set({
      stepIndex: next,
      targetStepIndex: next,
      transitionProgress: 1,
      remainingStepMs: 0,
      stepDurationMs: 0,
      generationId: generationId + 1,
      actionInProgress: null,
      playbackStatus: player.isAtEnd(next) ? 'completed' : 'paused',
    });
  },

  prevStep: () => {
    const { player, stepIndex, generationId } = get();
    if (!player) return;
    const prev = player.prevIndex(stepIndex);
    set({
      stepIndex: prev,
      targetStepIndex: prev,
      transitionProgress: 1,
      remainingStepMs: 0,
      stepDurationMs: 0,
      generationId: generationId + 1,
      actionInProgress: null,
      playbackStatus: 'paused',
    });
  },

  restart: () => {
    const { player, generationId } = get();
    if (!player) return;
    set({
      stepIndex: 0,
      targetStepIndex: 0,
      transitionProgress: 1,
      remainingStepMs: 0,
      stepDurationMs: 0,
      generationId: generationId + 1,
      actionInProgress: null,
      playbackStatus: 'paused',
    });
  },

  play: () => {
    const { player, stepIndex, playbackSpeed, generationId } = get();
    if (!player || player.reconstructor.totalSteps === 0) return;
    const startIdx = player.isAtEnd(stepIndex) ? 0 : stepIndex;
    const delayMs = player.getStepDelayMs(startIdx, playbackSpeed, false);
    const nextIdx = player.nextIndex(startIdx);
    const nextEvt = player.reconstructor.orderedEvents[nextIdx];
    set({
      stepIndex: startIdx,
      targetStepIndex: nextIdx,
      transitionProgress: 0,
      remainingStepMs: delayMs,
      stepDurationMs: delayMs,
      generationId: generationId + 1,
      actionInProgress: nextEvt ? `Stepping to L${nextEvt.source.line} (${nextEvt.event})` : null,
      playbackStatus: 'playing',
    });
  },

  pause: () => {
    const { playbackStatus, targetStepIndex, player, generationId } = get();
    if (playbackStatus === 'playing') {
      // Pause snaps cleanly to the committed/displayed step and invalidates pending callbacks
      const settled = player ? player.clampIndex(targetStepIndex > get().stepIndex && get().transitionProgress >= 0.85 ? targetStepIndex : get().stepIndex) : get().stepIndex;
      set({
        stepIndex: settled,
        targetStepIndex: settled,
        transitionProgress: 1,
        remainingStepMs: 0,
        stepDurationMs: 0,
        generationId: generationId + 1,
        actionInProgress: null,
        playbackStatus: 'paused',
      });
    }
  },

  stopPlayback: () => {
    set((s) => ({
      playbackStatus: 'paused',
      stepIndex: 0,
      targetStepIndex: 0,
      transitionProgress: 1,
      remainingStepMs: 0,
      stepDurationMs: 0,
      generationId: s.generationId + 1,
      actionInProgress: null,
    }));
  },

  setPlaybackSpeed: (speed) => {
    const state = get();
    if (state.playbackStatus === 'playing' && state.stepDurationMs > 0) {
      // V26: Rescale remaining time proportionally when switching playback speed mid-step
      const ratio = state.playbackSpeed / Math.max(0.25, speed);
      const nextDuration = Math.max(60, Math.round(state.stepDurationMs * ratio));
      const nextRemaining = Math.max(16, Math.round(state.remainingStepMs * ratio));
      set({
        playbackSpeed: speed,
        stepDurationMs: nextDuration,
        remainingStepMs: nextRemaining,
      });
      return;
    }
    set({ playbackSpeed: speed });
  },

  markCompleted: () =>
    set((s) => ({
      playbackStatus: 'completed',
      transitionProgress: 1,
      remainingStepMs: 0,
      actionInProgress: null,
      generationId: s.generationId + 1,
    })),
}));
