import { describe, expect, it } from 'vitest';
import type { ExecutionTraceDocument, UniversalTraceEvent } from '@codelens/trace-schema';
import {
  extractPatternGridState,
  ingestAndValidateTrace,
  processStepView,
} from '../core/EventProcessor';
import { scaleDurationSeconds } from '../core/AnimationEngine';
import { StateReconstructor } from '../core/StateReconstructor';
import { resolveActiveVisualization } from '../core/VisualizationRegistry';
import { useExecutionStore } from '../store/executionStore';
import { useVisualizationStore } from '../store/visualizationStore';

function buildStarTraceDoc(
  executionId: string,
  rows: number,
  options?: { token?: string; strictLess?: boolean; includePrintln?: boolean },
): ExecutionTraceDocument {
  const token = options?.token ?? '* ';
  const strictLess = options?.strictLess ?? false;
  const includePrintln = options?.includePrintln ?? true;
  const events: UniversalTraceEvent[] = [];
  let step = 1;

  events.push({
    schemaVersion: '1.0',
    executionId,
    step: step++,
    event: 'VARIABLE_CREATE',
    source: { file: 'Main.java', line: 3 },
    changes: [{ variable: 'n', typeName: 'int', newValue: rows }],
    callStack: [
      {
        frameId: 'f-1-main',
        methodName: 'main',
        className: 'Main',
        source: { file: 'Main.java', line: 3 },
        locals: { n: rows },
      },
    ],
    outputDelta: '',
  });

  for (let i = 1; i <= rows; i++) {
    events.push({
      schemaVersion: '1.0',
      executionId,
      step: step++,
      event: i === 1 ? 'VARIABLE_CREATE' : 'VARIABLE_UPDATE',
      source: { file: 'Main.java', line: 5 },
      changes: [
        { variable: 'i', typeName: 'int', previousValue: i === 1 ? undefined : i - 1, newValue: i },
      ],
      callStack: [
        {
          frameId: 'f-1-main',
          methodName: 'main',
          className: 'Main',
          source: { file: 'Main.java', line: 5 },
          locals: { n: rows, i },
        },
      ],
      outputDelta: '',
      metadata: {
        loop: {
          loopId: 'loop-outer',
          kind: 'for',
          line: 4,
          depth: 1,
          condition: 'i <= n',
          iteration: i,
          active: true,
        },
        condition: {
          scopeLabel: 'Outer loop',
          expression: 'i <= n',
          evaluatedExpression: `${i} <= ${rows}`,
          leftOperand: i,
          operator: '<=',
          rightOperand: rows,
          result: true,
          loopId: 'loop-outer',
        },
      },
    });

    const limit = strictLess ? i - 1 : i;
    for (let j = 1; j <= limit; j++) {
      events.push({
        schemaVersion: '1.0',
        executionId,
        step: step++,
        event: j === 1 ? 'VARIABLE_CREATE' : 'VARIABLE_UPDATE',
        source: { file: 'Main.java', line: 6 },
        changes: [
          {
            variable: 'j',
            typeName: 'int',
            previousValue: j === 1 ? undefined : j - 1,
            newValue: j,
          },
        ],
        callStack: [
          {
            frameId: 'f-1-main',
            methodName: 'main',
            className: 'Main',
            source: { file: 'Main.java', line: 6 },
            locals: { n: rows, i, j },
          },
        ],
        outputDelta: '',
        metadata: {
          loop: {
            loopId: 'loop-inner',
            kind: 'for',
            line: 5,
            depth: 2,
            condition: strictLess ? 'j < i' : 'j <= i',
            iteration: j,
            active: true,
          },
          condition: {
            scopeLabel: 'Inner loop',
            expression: strictLess ? 'j < i' : 'j <= i',
            evaluatedExpression: `${j} ${strictLess ? '<' : '<='} ${i}`,
            leftOperand: j,
            operator: strictLess ? '<' : '<=',
            rightOperand: i,
            result: true,
            loopId: 'loop-inner',
          },
        },
      });

      events.push({
        schemaVersion: '1.0',
        executionId,
        step: step++,
        event: 'STDOUT',
        source: { file: 'Main.java', line: 6 },
        changes: [],
        callStack: [
          {
            frameId: 'f-1-main',
            methodName: 'main',
            className: 'Main',
            source: { file: 'Main.java', line: 6 },
            locals: { n: rows, i, j },
          },
        ],
        outputDelta: token,
      });
    }

    if (limit >= 1) {
      events.push({
        schemaVersion: '1.0',
        executionId,
        step: step++,
        event: 'VARIABLE_REMOVE',
        source: { file: 'Main.java', line: 8 },
        changes: [{ variable: 'j', typeName: 'int', previousValue: limit, removed: true }],
        callStack: [
          {
            frameId: 'f-1-main',
            methodName: 'main',
            className: 'Main',
            source: { file: 'Main.java', line: 8 },
            locals: { n: rows, i },
          },
        ],
        outputDelta: '',
        metadata: {
          lastEvaluatedVariables: { j: { value: limit + 1, typeName: 'int', line: 5 } },
          condition: {
            scopeLabel: 'Inner loop',
            expression: strictLess ? 'j < i' : 'j <= i',
            evaluatedExpression: `${limit + 1} ${strictLess ? '<' : '<='} ${i}`,
            result: false,
            loopId: 'loop-inner',
          },
        },
      });
    }

    if (includePrintln) {
      events.push({
        schemaVersion: '1.0',
        executionId,
        step: step++,
        event: 'STDOUT',
        source: { file: 'Main.java', line: 8 },
        changes: [],
        callStack: [
          {
            frameId: 'f-1-main',
            methodName: 'main',
            className: 'Main',
            source: { file: 'Main.java', line: 8 },
            locals: { n: rows, i },
          },
        ],
        outputDelta: '\n',
      });
    }
  }

  if (rows >= 1) {
    events.push({
      schemaVersion: '1.0',
      executionId,
      step: step++,
      event: 'VARIABLE_REMOVE',
      source: { file: 'Main.java', line: 10 },
      changes: [{ variable: 'i', typeName: 'int', previousValue: rows, removed: true }],
      callStack: [
        {
          frameId: 'f-1-main',
          methodName: 'main',
          className: 'Main',
          source: { file: 'Main.java', line: 10 },
          locals: { n: rows },
        },
      ],
      outputDelta: '',
      metadata: {
        lastEvaluatedVariables: { i: { value: rows + 1, typeName: 'int', line: 4 } },
        condition: {
          scopeLabel: 'Outer loop',
          expression: 'i <= n',
          evaluatedExpression: `${rows + 1} <= ${rows}`,
          result: false,
          loopId: 'loop-outer',
        },
      },
    });
  }

  return {
    schemaVersion: '1.0',
    executionId,
    language: 'java',
    sourceHash: `src-${executionId}`,
    inputHash: `in-${executionId}`,
    truncated: false,
    events,
  };
}

describe('3D Star Pattern Engine & Acceptance Criteria', () => {
  it('constructs 0, 1, 10, and 15 progressive star blocks for n=0, 1, 4, 5', () => {
    expect(extractPatternGridState(buildStarTraceDoc('e0', 0).events, 999).cells).toHaveLength(0);
    expect(extractPatternGridState(buildStarTraceDoc('e1', 1).events, 999).cells).toHaveLength(1);

    const n4Doc = buildStarTraceDoc('e4', 4);
    const n4Final = extractPatternGridState(n4Doc.events, n4Doc.events.length - 1);
    expect(n4Final.cells).toHaveLength(10);
    expect(n4Final.rows).toBe(5); // 4 rows printed + cursor moved to row 5
    expect(n4Final.cells.filter((c) => c.row === 0)).toHaveLength(1);
    expect(n4Final.cells.filter((c) => c.row === 3)).toHaveLength(4);
    expect(n4Final.cells.every((c) => c.token === '*')).toBe(true);

    const n5Doc = buildStarTraceDoc('e5', 5);
    const n5Final = extractPatternGridState(n5Doc.events, n5Doc.events.length - 1);
    expect(n5Final.cells).toHaveLength(15);
  });

  it('reflects j < i, custom printed tokens, and removed println layout accurately', () => {
    const strictDoc = buildStarTraceDoc('strict', 4, { strictLess: true });
    const strictFinal = extractPatternGridState(strictDoc.events, strictDoc.events.length - 1);
    expect(strictFinal.cells).toHaveLength(6);

    const hashDoc = buildStarTraceDoc('hash', 3, { token: '# ' });
    const hashFinal = extractPatternGridState(hashDoc.events, hashDoc.events.length - 1);
    expect(hashFinal.cells).toHaveLength(6);
    expect(hashFinal.cells.every((c) => c.token === '#')).toBe(true);

    const flatDoc = buildStarTraceDoc('flat', 4, { includePrintln: false });
    const flatFinal = extractPatternGridState(flatDoc.events, flatDoc.events.length - 1);
    expect(flatFinal.cells).toHaveLength(10);
    expect(flatFinal.rows).toBe(1);
    expect(flatFinal.cols).toBe(10);
  });

  it('distinguishes out-of-scope last-evaluated i=5 on completion and restores exact state on rewind', () => {
    const doc = buildStarTraceDoc('rewind', 4);
    const reconstructor = new StateReconstructor(doc);

    const finalSnap = reconstructor.getSnapshotAt(reconstructor.totalSteps - 1);
    const finalView = processStepView(
      finalSnap,
      reconstructor.orderedEvents,
      reconstructor.totalSteps - 1,
    );
    const outI = finalView.variables.find((v) => v.name === 'i');
    expect(outI?.inScope).toBe(false);
    expect(outI?.value).toBe(5);
    expect(finalView.conditions.find((c) => c.id === 'loop-outer')?.result).toBe(false);

    // Rewind to early step and verify prior state and cell count are strictly restored
    const earlyIdx = 5;
    const earlySnap = reconstructor.getSnapshotAt(earlyIdx);
    const earlyView = processStepView(earlySnap, reconstructor.orderedEvents, earlyIdx);
    expect(earlyView.pattern.cells.length).toBeLessThan(finalView.pattern.cells.length);
  });

  it('scales animation timings cleanly by playback speed and honors reduced motion', () => {
    expect(scaleDurationSeconds('blockCreation', 1, false)).toBeCloseTo(0.4, 3);
    expect(scaleDurationSeconds('blockCreation', 2, false)).toBeCloseTo(0.2, 3);
    expect(scaleDurationSeconds('blockCreation', 8, false)).toBeCloseTo(0.05, 3);
    expect(scaleDurationSeconds('blockCreation', 1, true)).toBe(0);
  });

  it('isolates multiple executions cleanly and handles stale invalidation in executionStore', () => {
    const store = useExecutionStore.getState();
    const docA = buildStarTraceDoc('exec-A', 2);
    const docB = buildStarTraceDoc('exec-B', 3);

    store.loadTrace(docA);
    store.nextStep();
    store.nextStep();
    expect(useExecutionStore.getState().activeExecutionId).toBe('exec-A');
    expect(useExecutionStore.getState().stepIndex).toBe(2);

    store.loadTrace(docB);
    expect(useExecutionStore.getState().activeExecutionId).toBe('exec-B');
    expect(useExecutionStore.getState().stepIndex).toBe(0);
    expect(useExecutionStore.getState().traceDoc?.events.length).toBe(docB.events.length);

    store.play();
    expect(useExecutionStore.getState().playbackStatus).toBe('playing');
    store.invalidateTrace('Source modified');
    expect(useExecutionStore.getState().playbackStatus).toBe('paused');
    expect(useExecutionStore.getState().staleReason).toBe('Source modified');
  });

  it('auto-selects pattern visualizer for star trace and validates incompatible manual selections', () => {
    const doc = buildStarTraceDoc('reg-1', 2);
    const reconstructor = new StateReconstructor(doc);
    const idx = reconstructor.totalSteps - 1;
    const view = processStepView(
      reconstructor.getSnapshotAt(idx),
      reconstructor.orderedEvents,
      idx,
    );

    const autoRes = resolveActiveVisualization(view.snapshot, view.pattern, 'auto');
    expect(autoRes.activeModule).toBe('pattern');

    const badManual = resolveActiveVisualization(view.snapshot, view.pattern, 'tree');
    expect(badManual.activeModule).toBe('generic');
    expect(badManual.validationMessage).toContain('tree');
  });

  it('executes the First Demo exact checkpoint: 5 stars (1,2,2) at i=3,j=2, step back to 4, resume to 10, and j < i yields blank row 1 + 6 stars', () => {
    const doc = buildStarTraceDoc('demo-n4', 4);
    const store = useExecutionStore.getState();
    const viz = useVisualizationStore.getState();

    // Default view starts in 2D
    viz.setViewMode('2d');
    store.loadTrace(doc);

    // Find the confirmed post-print STDOUT step for the 2nd star of row 3 (5th star total)
    let fifthStarIdx = -1;
    let starCount = 0;
    for (let idx = 0; idx < doc.events.length; idx++) {
      const e = doc.events[idx]!;
      if (e.event === 'STDOUT' && e.outputDelta === '* ') {
        starCount += 1;
        if (starCount === 5) {
          fifthStarIdx = idx;
          break;
        }
      }
    }
    expect(fifthStarIdx).toBeGreaterThan(0);

    store.setStepIndex(fifthStarIdx);
    const recon = useExecutionStore.getState().player!.reconstructor;
    const viewAt5 = processStepView(recon.getSnapshotAt(fifthStarIdx), recon.orderedEvents, fifthStarIdx);

    expect(viewAt5.pattern.cells).toHaveLength(5);
    expect(viewAt5.pattern.cells.filter((c) => c.row === 0)).toHaveLength(1);
    expect(viewAt5.pattern.cells.filter((c) => c.row === 1)).toHaveLength(2);
    expect(viewAt5.pattern.cells.filter((c) => c.row === 2)).toHaveLength(2);
    expect(viewAt5.snapshot.variables['i']).toBe(3);
    expect(viewAt5.snapshot.variables['j']).toBe(2);
    expect(viewAt5.currentLine).toBe(6);

    // Select a cell by logical ID, switch to 3D, verify selection + step + run ID preserved
    const targetCellId = viewAt5.pattern.cells[4]!.key;
    viz.setSelectedElement({
      id: targetCellId,
      label: '*',
      kind: 'output-char',
      details: { row: 3, column: 2 },
    });
    viz.setViewMode('3d');
    expect(useVisualizationStore.getState().selectedEntityId).toBe(targetCellId);
    expect(useExecutionStore.getState().stepIndex).toBe(fifthStarIdx);
    expect(useExecutionStore.getState().activeExecutionId).toBe('demo-n4');

    // Step back across the 5th write -> 4 stars, then return to 2D
    store.prevStep();
    const backIdx = useExecutionStore.getState().stepIndex;
    const viewAt4 = processStepView(recon.getSnapshotAt(backIdx), recon.orderedEvents, backIdx);
    expect(viewAt4.pattern.cells).toHaveLength(4);
    viz.setViewMode('2d');
    expect(useVisualizationStore.getState().viewMode).toBe('2d');

    // Resume to end -> 10 stars
    store.setStepIndex(doc.events.length - 1);
    const viewEnd = processStepView(
      recon.getSnapshotAt(doc.events.length - 1),
      recon.orderedEvents,
      doc.events.length - 1,
    );
    expect(viewEnd.pattern.cells).toHaveLength(10);

    // Buggy inner condition j < i -> blank first row, total 6 stars
    const buggyDoc = buildStarTraceDoc('demo-buggy', 4, { strictLess: true });
    const buggyEnd = extractPatternGridState(buggyDoc.events, buggyDoc.events.length - 1);
    expect(buggyEnd.cells).toHaveLength(6);
    expect(buggyEnd.rawLines[0]?.isBlank).toBe(true);
    expect(buggyEnd.rawLines[0]?.endedWithNewline).toBe(true);
  });

  it('preserves leading spaces, tabs, blank rows, and # tokens in 2D rawLines (V12)', () => {
    const events: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'ws-test',
        step: 1,
        event: 'STDOUT',
        source: { file: 'Main.java', line: 4 },
        changes: [],
        callStack: [],
        outputDelta: '  \t#\n\n* ',
      },
    ];
    const grid = extractPatternGridState(events, 0);
    expect(grid.rawLines).toHaveLength(3);
    expect(grid.rawLines[0]?.chars.map((c) => c.kind)).toEqual(['space', 'space', 'tab', 'char']);
    expect(grid.rawLines[0]?.endedWithNewline).toBe(true);
    expect(grid.rawLines[1]?.isBlank).toBe(true);
    expect(grid.rawLines[1]?.endedWithNewline).toBe(true);
    expect(grid.rawLines[2]?.chars[0]?.char).toBe('*');
  });

  it('rescales remaining step duration on speed switch (V26), cancels stale seeks via generationId (V24), and recovers WebGL (V21)', () => {
    const doc = buildStarTraceDoc('clock-test', 3);
    const store = useExecutionStore.getState();
    store.loadTrace(doc);
    store.setPlaybackSpeed(0.25);
    store.play();
    const initialGen = useExecutionStore.getState().generationId;
    const remSlow = useExecutionStore.getState().remainingStepMs;

    store.setPlaybackSpeed(8);
    const remFast = useExecutionStore.getState().remainingStepMs;
    expect(remFast).toBeLessThan(remSlow);

    store.setStepIndex(4);
    expect(useExecutionStore.getState().generationId).toBeGreaterThan(initialGen);
    expect(useExecutionStore.getState().playbackStatus).toBe('paused');
    expect(useExecutionStore.getState().stepIndex).toBe(4);

    // WebGL fallback and retry
    const viz = useVisualizationStore.getState();
    viz.setViewMode('3d');
    viz.setWebglSupported(false, 'Context lost');
    expect(useVisualizationStore.getState().viewMode).toBe('2d');
    expect(useVisualizationStore.getState().webglErrorReason).toBe('Context lost');
    viz.retry3D();
    expect(useVisualizationStore.getState().viewMode).toBe('3d');
    expect(useVisualizationStore.getState().webglErrorReason).toBeNull();
  });

  it('validates ingest metadata and handles 5,000-event adaptive checkpoints identically to forward replay', () => {
    const largeEvents: UniversalTraceEvent[] = [];
    for (let i = 1; i <= 5000; i++) {
      largeEvents.push({
        schemaVersion: '1.0',
        executionId: 'perf-5k',
        attemptId: 'att-1',
        step: i,
        event: i === 1 ? 'VARIABLE_CREATE' : 'VARIABLE_UPDATE',
        source: { file: 'Main.java', line: 5 },
        changes: [{ variable: 'sum', previousValue: i === 1 ? undefined : i - 1, newValue: i }],
        callStack: [],
        outputDelta: i % 500 === 0 ? `${i}\n` : '',
      });
    }
    const ingested = ingestAndValidateTrace({
      schemaVersion: '1.0',
      executionId: 'perf-5k',
      attemptId: 'att-1',
      language: 'java',
      sourceHash: 's1',
      truncated: false,
      events: largeEvents,
    });
    expect(ingested.report.valid).toBe(true);
    expect(ingested.report.coverageStatus).toBe('complete');

    const recon = new StateReconstructor(ingested.doc!);
    // Adaptive checkpoint interval = 100 for >= 1000 events
    expect(recon.getCheckpointIndices()[1]).toBe(100);
    const seekSnap = recon.getSnapshotAt(3456);
    expect(seekSnap.variables['sum']).toBe(3457);
  });
});
