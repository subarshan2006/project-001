import type { ExecutionTraceDocument } from '@codelens/trace-schema';
import {
  deduplicateAndOrderEvents,
  TraceTimelineEngine,
  type ExecutionSnapshot,
  type TimelineEntry,
} from '@codelens/visualization-core';

/**
 * Wraps TraceTimelineEngine with deduplication and bounded checkpoint state reconstruction
 * so forward stepping, rewind, and timeline jumps produce identical, exact snapshots.
 */
export class StateReconstructor {
  readonly engine: TraceTimelineEngine;
  readonly orderedEvents: ExecutionTraceDocument['events'];
  readonly hasSequenceGap: boolean;
  readonly missingSteps: number[];
  readonly lastContiguousSeq: number;

  constructor(traceDoc: ExecutionTraceDocument, checkpointInterval?: number) {
    const deduped = deduplicateAndOrderEvents(traceDoc.events, traceDoc.attemptId);
    this.orderedEvents = deduped.events;
    this.hasSequenceGap = deduped.hasGap;
    this.missingSteps = deduped.missingSteps;
    this.lastContiguousSeq = deduped.lastContiguousSeq;
    this.engine = new TraceTimelineEngine(this.orderedEvents, checkpointInterval);
  }

  get totalSteps(): number {
    return this.orderedEvents.length;
  }

  getSnapshotAt(index: number): ExecutionSnapshot {
    return this.engine.getSnapshotAtIndex(index);
  }

  getTimelineEntries(): TimelineEntry[] {
    return this.engine.getTimelineEntries();
  }

  getCheckpointIndices(): number[] {
    return this.engine.getCheckpointIndices();
  }
}
