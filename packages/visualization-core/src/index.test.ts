import { describe, expect, it } from 'vitest';
import {
  compareTraces,
  createDefaultVisualizationRegistry,
  deduplicateAndOrderEvents,
  GenericStateAdapter,
  reconstructSnapshot,
  SUPPORTED_PLAYBACK_SPEEDS,
  TraceTimelineEngine,
  VisualizationRegistry,
} from './index.js';
import type { UniversalTraceEvent } from '@codelens/trace-schema';

function buildLoopEvents(count: number): UniversalTraceEvent[] {
  const events: UniversalTraceEvent[] = [];
  for (let i = 1; i <= count; i++) {
    events.push({
      schemaVersion: '1.0',
      executionId: 'exec_loop',
      step: i,
      event: i === 1 ? 'VARIABLE_CREATE' : 'VARIABLE_UPDATE',
      source: { file: 'program.py', line: 3 },
      changes: [{ variable: 'sum', previousValue: i === 1 ? undefined : i - 1, newValue: i }],
      callStack: [],
      outputDelta: i % 10 === 0 ? `${i}\n` : '',
    });
  }
  return events;
}

describe('visualization-core Sprint 6 engine', () => {
  it('exposes the required playback speeds', () => {
    expect([...SUPPORTED_PLAYBACK_SPEEDS]).toEqual([0.25, 0.5, 1, 1.5, 2, 4, 8]);
  });

  it('reconstructs observable state strictly up to the requested step', () => {
    const events: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'exec_1',
        step: 1,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 4 },
        changes: [{ variable: 'sum', newValue: 10 }],
        callStack: [],
        outputDelta: '',
      },
      {
        schemaVersion: '1.0',
        executionId: 'exec_1',
        step: 2,
        event: 'VARIABLE_UPDATE',
        source: { file: 'Main.java', line: 5 },
        changes: [{ variable: 'sum', previousValue: 10, newValue: 15 }],
        callStack: [],
        outputDelta: '15\n',
      },
    ];

    const step1 = reconstructSnapshot(events, 1);
    expect(step1.variables['sum']).toBe(10);
    expect(step1.stdout).toBe('');

    const step2 = reconstructSnapshot(events, 2);
    expect(step2.variables['sum']).toBe(15);
    expect(step2.stdout).toBe('15\n');
  });

  it('builds periodic checkpoints and reconstructs exact prior state on rewind', () => {
    const events = buildLoopEvents(60);
    const engine = new TraceTimelineEngine(events, 20);

    expect(engine.getCheckpointIndices()).toEqual([0, 20, 40]);

    const late = engine.getSnapshotAtIndex(55);
    expect(late.variables['sum']).toBe(56);
    expect(late.stdout).toBe('10\n20\n30\n40\n50\n');

    // Rewind past checkpoint 40 and checkpoint 20
    const rewound = engine.getSnapshotAtIndex(14);
    expect(rewound.variables['sum']).toBe(15);
    expect(rewound.stdout).toBe('10\n');
    expect(rewound.activeSource?.file).toBe('program.py');
  });

  it('resolves specialized panels and falls back to GenericStateAdapter when unmatched', () => {
    const registry = new VisualizationRegistry().register(new GenericStateAdapter());
    const emptySnapshot = new TraceTimelineEngine([]).getSnapshotAtIndex(0);

    const fallbackPanels = registry.resolvePanels(emptySnapshot);
    expect(fallbackPanels).toHaveLength(1);
    expect(fallbackPanels[0]?.isFallback).toBe(true);
    expect(fallbackPanels[0]?.id).toBe('generic-state');

    const fullRegistry = createDefaultVisualizationRegistry();
    const events = buildLoopEvents(10);
    const snap = new TraceTimelineEngine(events).getSnapshotAtIndex(9);
    const panels = fullRegistry.resolvePanels(snap);
    expect(panels.some((p) => p.id === 'variables-arithmetic')).toBe(true);
    expect(panels.some((p) => p.id === 'console-pattern')).toBe(true);
  });

  it('progressively reconstructs nested loops, branches, stdin reads, and pattern rows (Sprint 7)', () => {
    const events: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'tri_1',
        step: 1,
        event: 'STDIN_READ',
        source: { file: 'Main.java', line: 5 },
        changes: [],
        callStack: [],
        outputDelta: '',
        metadata: { stdinRead: { method: 'nextInt', value: 2 } },
      },
      {
        schemaVersion: '1.0',
        executionId: 'tri_1',
        step: 2,
        event: 'LOOP_ITERATION',
        source: { file: 'Main.java', line: 7 },
        changes: [{ variable: 'r', newValue: 1 }],
        callStack: [],
        outputDelta: '',
        metadata: {
          loop: {
            loopId: 'loop-for-L6',
            kind: 'for',
            line: 6,
            depth: 1,
            condition: 'r <= rows',
            iteration: 1,
            active: true,
          },
        },
      },
      {
        schemaVersion: '1.0',
        executionId: 'tri_1',
        step: 3,
        event: 'STDOUT',
        source: { file: 'Main.java', line: 8 },
        changes: [],
        callStack: [],
        outputDelta: '*',
      },
      {
        schemaVersion: '1.0',
        executionId: 'tri_1',
        step: 4,
        event: 'STDOUT',
        source: { file: 'Main.java', line: 10 },
        changes: [],
        callStack: [],
        outputDelta: '\n',
      },
      {
        schemaVersion: '1.0',
        executionId: 'tri_1',
        step: 5,
        event: 'BRANCH_DECISION',
        source: { file: 'Main.java', line: 12 },
        changes: [],
        callStack: [],
        outputDelta: '',
        metadata: { branch: { condition: 'r == 1', taken: true } },
      },
    ];

    const engine = new TraceTimelineEngine(events);
    const snap3 = engine.getSnapshotAtIndex(2);
    expect(snap3.stdout).toBe('*');
    expect(snap3.consoleInputs[0]?.value).toBe(2);
    expect(snap3.activeLoops[0]?.iteration).toBe(1);

    const snap5 = engine.getSnapshotAtIndex(4);
    expect(snap5.recentBranches[0]?.taken).toBe(true);
    const panels = createDefaultVisualizationRegistry().resolvePanels(snap5);
    expect(panels.some((p) => p.id === 'control-flow-loops')).toBe(true);
    expect(panels.some((p) => p.id === 'console-pattern')).toBe(true);
  });

  it('extracts 1D arrays with prefix sums & sliding window, strings, and 2D matrices (Sprint 8)', () => {
    const events: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'dsa_1',
        step: 1,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 3 },
        changes: [
          { variable: 'arr', newValue: [2, 4, 6] },
          { variable: 'left', newValue: 0 },
          { variable: 'right', newValue: 2 },
          { variable: 's', newValue: 'aba' },
          {
            variable: 'mat',
            newValue: [
              [1, 2],
              [3, 4],
            ],
          },
          { variable: 'r', newValue: 1 },
          { variable: 'c', newValue: 0 },
        ],
        callStack: [],
        outputDelta: '',
      },
      {
        schemaVersion: '1.0',
        executionId: 'dsa_1',
        step: 2,
        event: 'ARRAY_UPDATE',
        source: { file: 'Main.java', line: 4 },
        changes: [
          { variable: 'arr', previousValue: [2, 4, 6], newValue: [2, 9, 6] },
          { variable: 'right', previousValue: 2, newValue: 1 },
        ],
        callStack: [],
        outputDelta: '',
      },
    ];

    const snap = new TraceTimelineEngine(events).getSnapshotAtIndex(1);
    const panels = createDefaultVisualizationRegistry().resolvePanels(snap);

    const arrPanel = panels.find((p) => p.id === 'array-sequence')?.viewModel as {
      arrays: Array<{
        prefixSums: number[];
        changedIndices: number[];
        slidingWindow: { start: number; end: number } | null;
      }>;
    };
    expect(arrPanel.arrays[0]?.prefixSums).toEqual([2, 11, 17]);
    expect(arrPanel.arrays[0]?.changedIndices).toEqual([1]);
    expect(arrPanel.arrays[0]?.slidingWindow).toMatchObject({ start: 0, end: 1 });

    const strPanel = panels.find((p) => p.id === 'string-tiles')?.viewModel as {
      strings: Array<{ chars: string[]; substringRange: [number, number] | null }>;
    };
    expect(strPanel.strings[0]?.chars).toEqual(['a', 'b', 'a']);
    expect(strPanel.strings[0]?.substringRange).toEqual([0, 1]);

    const matPanel = panels.find((p) => p.id === 'matrix-grid')?.viewModel as {
      matrices: Array<{ activeRow: number | null; activeCol: number | null }>;
    };
    expect(matPanel.matrices[0]?.activeRow).toBe(1);
    expect(matPanel.matrices[0]?.activeCol).toBe(0);
  });

  it('handles aliased cyclic linked lists and Java collections (Sprint 9)', () => {
    const events: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'lin_1',
        step: 1,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 5 },
        changes: [
          {
            variable: 'st',
            newValue: {
              refId: 'obj_10',
              typeName: 'java.util.Stack',
              $collectionKind: 'stack',
              $capacity: 10,
              $items: [5, 12],
            },
          },
          {
            variable: 'aliasSt',
            newValue: {
              refId: 'obj_10',
              typeName: 'java.util.Stack',
              $collectionKind: 'stack',
              $capacity: 10,
              $items: [5, 12],
            },
          },
        ],
        callStack: [],
        outputDelta: '',
        metadata: {
          objectGraph: {
            roots: [
              { variable: 'head', refId: 'obj_1' },
              { variable: 'alias', refId: 'obj_1' },
            ],
            nodes: {
              obj_1: {
                refId: 'obj_1',
                typeName: 'Node',
                fields: { val: 10, next: { refId: 'obj_2', typeName: 'Node' } },
              },
              obj_2: {
                refId: 'obj_2',
                typeName: 'Node',
                fields: { val: 20, next: { refId: 'obj_1', typeName: 'Node' } },
              },
            },
          },
        },
      },
    ];

    const snap = new TraceTimelineEngine(events).getSnapshotAtIndex(0);
    const panels = createDefaultVisualizationRegistry().resolvePanels(snap);

    const ll = panels.find((p) => p.id === 'object-graph-linked')?.viewModel as {
      linkedChains: Array<{ kind: string; nodeRefIds: string[]; cycleTargetRefId: string | null }>;
      aliasesByRefId: Record<string, string[]>;
    };
    expect(ll.linkedChains[0]?.kind).toBe('circular');
    expect(ll.linkedChains[0]?.nodeRefIds).toEqual(['obj_1', 'obj_2']);
    expect(ll.linkedChains[0]?.cycleTargetRefId).toBe('obj_1');
    expect(ll.aliasesByRefId['obj_1']).toEqual(['head', 'alias']);

    const col = panels.find((p) => p.id === 'collection-structures')?.viewModel as {
      collections: Array<{ name: string; kind: string; aliasedWith: string[]; items: unknown[] }>;
    };
    expect(col.collections[0]?.kind).toBe('stack');
    expect(col.collections[0]?.items).toEqual([5, 12]);
    expect(col.collections[0]?.aliasedWith).toEqual(['aliasSt']);
  });

  it('builds synchronized BFS graph, binary tree/heap, and recursion call tree (Sprint 10)', () => {
    const events: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'tree_graph_1',
        step: 1,
        event: 'METHOD_CALL',
        source: { file: 'Main.java', line: 10 },
        changes: [],
        callStack: [
          {
            frameId: 'f-2-fib',
            methodName: 'fib',
            className: 'Main',
            source: { file: 'Main.java', line: 10 },
            locals: { n: 3 },
          },
          {
            frameId: 'f-1-main',
            methodName: 'main',
            className: 'Main',
            source: { file: 'Main.java', line: 20 },
            locals: {},
          },
        ],
        outputDelta: '',
      },
      {
        schemaVersion: '1.0',
        executionId: 'tree_graph_1',
        step: 2,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 22 },
        changes: [
          {
            variable: 'adj',
            newValue: {
              refId: 'obj_1',
              typeName: 'java.util.ArrayList',
              $collectionKind: 'arraylist',
              $items: [[1, 2], [0], [0]],
            },
          },
          { variable: 'visited', newValue: [true, false, false] },
          {
            variable: 'q',
            newValue: {
              refId: 'obj_2',
              typeName: 'java.util.LinkedList',
              $collectionKind: 'queue',
              $items: [1, 2],
            },
          },
          { variable: 'u', newValue: 0 },
        ],
        callStack: [],
        outputDelta: '',
        metadata: {
          objectGraph: {
            roots: [{ variable: 'root', refId: 'obj_10' }],
            nodes: {
              obj_10: {
                refId: 'obj_10',
                typeName: 'TreeNode',
                fields: {
                  val: 10,
                  left: { refId: 'obj_11', typeName: 'TreeNode' },
                  right: null,
                },
              },
              obj_11: {
                refId: 'obj_11',
                typeName: 'TreeNode',
                fields: { val: 5, left: null, right: null },
              },
            },
          },
        },
      },
      {
        schemaVersion: '1.0',
        executionId: 'tree_graph_1',
        step: 3,
        event: 'METHOD_RETURN',
        source: { file: 'Main.java', line: 12 },
        changes: [{ variable: '$return(fib)', newValue: 2 }],
        callStack: [],
        outputDelta: '',
      },
    ];

    const snap = new TraceTimelineEngine(events).getSnapshotAtIndex(2);
    const panels = createDefaultVisualizationRegistry().resolvePanels(snap);

    const graphPanel = panels.find((p) => p.id === 'graph-traversal')?.viewModel as {
      nodes: Array<{ id: string; visited: boolean; current: boolean; inQueueOrStack: boolean }>;
      edges: Array<{ source: string; target: string }>;
      directed: boolean;
    };
    expect(graphPanel.directed).toBe(false);
    expect(graphPanel.nodes[0]).toMatchObject({ visited: true, current: true });
    expect(graphPanel.nodes[1]?.inQueueOrStack).toBe(true);
    expect(graphPanel.edges).toHaveLength(2);

    const treePanel = panels.find((p) => p.id === 'tree-heap')?.viewModel as {
      trees: Array<{ nodes: Array<{ label: string }> }>;
    };
    expect(treePanel.trees[0]?.nodes.map((n) => n.label)).toEqual(['5', '10']);

    const recPanel = panels.find((p) => p.id === 'recursion-call-tree')?.viewModel as {
      nodes: Array<{ methodName: string; returned: boolean; returnValue?: unknown }>;
    };
    expect(recPanel.nodes[0]).toMatchObject({
      methodName: 'fib',
      returned: true,
      returnValue: 2,
    });
  });

  it('recognizes DP tables, N-Queens backtracking, DSU components, Segment Tree, Trie, and bit ops (Sprint 11)', () => {
    const events: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'adv_1',
        step: 1,
        event: 'VARIABLE_UPDATE',
        source: { file: 'Main.java', line: 12 },
        changes: [
          {
            variable: 'dp',
            previousValue: [
              [0, 0],
              [0, 0],
            ],
            newValue: [
              [0, 0],
              [0, 5],
            ],
          },
          { variable: 'queens', newValue: [1, 3, 0, 2] },
          { variable: 'parent', newValue: [0, 0, 2, 2] },
          { variable: 'seg', newValue: [0, 10, 4, 6] },
          { variable: 'mask', previousValue: 1, newValue: 5 },
        ],
        callStack: [],
        outputDelta: '',
        metadata: {
          bitOp: {
            expression: 'mask = mask ^ 4',
            operator: '^',
            targetVariable: 'mask',
            previousValue: 1,
            newValue: 5,
          },
          objectGraph: {
            roots: [{ variable: 'trieRoot', refId: 'obj_1' }],
            nodes: {
              obj_1: {
                refId: 'obj_1',
                typeName: 'TrieNode',
                fields: {
                  isEnd: false,
                  children: [{ refId: 'obj_2', typeName: 'TrieNode' }, null],
                },
              },
              obj_2: {
                refId: 'obj_2',
                typeName: 'TrieNode',
                fields: { isEnd: true, children: [null, null] },
              },
            },
          },
        },
      },
    ];

    const snap = new TraceTimelineEngine(events).getSnapshotAtIndex(0);
    const panels = createDefaultVisualizationRegistry().resolvePanels(snap);

    expect(panels.some((p) => p.id === 'dp-table')).toBe(true);
    expect(panels.some((p) => p.id === 'backtracking-board')).toBe(true);
    const dsu = panels.find((p) => p.id === 'dsu-forest')?.viewModel as {
      components: Array<{ root: number; members: number[] }>;
    };
    expect(dsu.components).toHaveLength(2);
    expect(panels.some((p) => p.id === 'segment-fenwick')).toBe(true);
    expect(panels.some((p) => p.id === 'trie-structure')).toBe(true);
    expect(panels.some((p) => p.id === 'bit-manipulation')).toBe(true);
  });

  it('compares traces across two code versions (Sprint 12)', () => {
    const v1: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'v1',
        step: 1,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 3 },
        changes: [{ variable: 'ans', newValue: 10 }],
        callStack: [],
        outputDelta: '10\n',
      },
    ];
    const v2: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'v2',
        step: 1,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 3 },
        changes: [{ variable: 'ans', newValue: 20 }],
        callStack: [],
        outputDelta: '20\n',
      },
    ];

    const diff = compareTraces(v1, v2);
    expect(diff.stdoutChanged).toBe(true);
    expect(diff.variableDiffs[0]).toMatchObject({
      variable: 'ans',
      baseValue: 10,
      candidateValue: 20,
    });
  });

  it('enforces rewind checkpoint equivalence (EC-09-03) and sequence deduplication/gap detection (EC-09-04)', () => {
    const outOfOrderEvents: UniversalTraceEvent[] = [
      {
        schemaVersion: '1.0',
        executionId: 'e17',
        attemptId: 'att-1',
        step: 3,
        event: 'STDOUT',
        source: { file: 'Main.java', line: 5 },
        changes: [],
        callStack: [],
        outputDelta: 'ok\n',
      },
      {
        schemaVersion: '1.0',
        executionId: 'e17',
        attemptId: 'att-1',
        step: 1,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 3 },
        changes: [{ variable: 'sum', newValue: 10 }],
        callStack: [],
        outputDelta: '',
      },
      {
        schemaVersion: '1.0',
        executionId: 'e17',
        attemptId: 'att-1',
        step: 1,
        event: 'VARIABLE_CREATE',
        source: { file: 'Main.java', line: 3 },
        changes: [{ variable: 'sum', newValue: 999 }],
        callStack: [],
        outputDelta: '',
      },
      {
        schemaVersion: '1.0',
        executionId: 'e17',
        attemptId: 'att-stale',
        step: 2,
        event: 'VARIABLE_UPDATE',
        source: { file: 'Main.java', line: 4 },
        changes: [{ variable: 'sum', newValue: 15 }],
        callStack: [],
        outputDelta: '',
      },
    ];

    const dedup = deduplicateAndOrderEvents(outOfOrderEvents, 'att-1');
    expect(dedup.events).toHaveLength(2);
    expect(dedup.hasGap).toBe(true);
    expect(dedup.missingSteps).toEqual([2]);
    expect(dedup.lastContiguousSeq).toBe(1);

    const contiguous: UniversalTraceEvent[] = Array.from({ length: 35 }, (_, idx) => ({
      schemaVersion: '1.0',
      executionId: 'e17-cont',
      step: idx + 1,
      event: idx % 2 === 0 ? 'VARIABLE_UPDATE' : 'STDOUT',
      source: { file: 'Main.java', line: (idx % 10) + 1 },
      changes: [{ variable: 'sum', newValue: (idx + 1) * 5 }],
      callStack: [],
      outputDelta: idx % 2 === 1 ? `${idx}\n` : '',
    }));

    const engine = new TraceTimelineEngine(contiguous, 10);
    for (let i = contiguous.length - 1; i >= 0; i--) {
      const fromCheckpoint = engine.getSnapshotAtIndex(i);
      const fromStart = reconstructSnapshot(contiguous, contiguous[i]!.step);
      expect(fromCheckpoint.variables).toEqual(fromStart.variables);
      expect(fromCheckpoint.stdout).toEqual(fromStart.stdout);
      expect(fromCheckpoint.step).toEqual(fromStart.step);
    }
  });

  it('enforces Sprint 19 data structure inference guards, jagged/null matrices, UTF-16 Tamil/emoji strings, OOB boundaries & DP zero writes (EC-05..EC-08)', () => {
    const registry = createDefaultVisualizationRegistry();

    // EC-05-01 + EC-05-03 + EC-05-02: zero-filled graph/arbitrary scores stay matrix (not graph), and jagged/null rows work
    const snapMatrix = reconstructSnapshot(
      [
        {
          schemaVersion: '1.0',
          executionId: 's19-m',
          step: 1,
          event: 'VARIABLE_CREATE',
          source: { file: 'Main.java', line: 3 },
          changes: [
            {
              variable: 'graph',
              newValue: [
                [10, 20],
                [30, 40],
              ],
            },
            { variable: 'jagged', newValue: [[1, 2, 3], null, [9]] },
          ],
          callStack: [],
          outputDelta: '',
        },
      ],
      1,
    );
    const matPanels = registry.resolvePanels(snapMatrix);
    expect(matPanels.some((p) => p.id === 'graph-traversal')).toBe(false);
    const matPanel = matPanels.find((p) => p.id === 'matrix-grid')!.viewModel as {
      matrices: Array<{ name: string; nullRowIndices?: number[] }>;
    };
    const jag = matPanel.matrices.find((m) => m.name === 'jagged')!;
    expect(jag.nullRowIndices).toEqual([1]);

    // Explicit graph mapping enables Graph view when explicitly configured (EC-05-01 / EC-08-04 zero weight sentinel)
    const explicitSnap = {
      ...reconstructSnapshot(
        [
          {
            schemaVersion: '1.0',
            executionId: 's19-g',
            step: 1,
            event: 'VARIABLE_CREATE',
            source: { file: 'Main.java', line: 3 },
            changes: [
              {
                variable: 'g',
                newValue: [
                  [null, 0],
                  [null, null],
                ],
              },
            ],
            callStack: [],
            outputDelta: '',
          },
        ],
        1,
      ),
      customMapping: { explicitGraphMatrixVars: ['g'] },
    };
    const gPanel = registry.resolvePanels(explicitSnap).find((p) => p.id === 'graph-traversal');
    expect(gPanel).toBeDefined();
    expect(
      (gPanel!.viewModel as { edges: Array<{ source: string; target: string; weight?: number }> })
        .edges,
    ).toEqual([{ id: '0->1', source: '0', target: '1', weight: 0 }]);

    // EC-05-04 + EC-05-05 + EC-07-03: Custom field mapping `link`, distinct duplicate-val nodes, cyclic tree warning
    const graphSnap = reconstructSnapshot(
      [
        {
          schemaVersion: '1.0',
          executionId: 's19-og',
          step: 1,
          event: 'OBJECT_ALLOC',
          source: { file: 'Main.java', line: 4 },
          changes: [],
          callStack: [],
          outputDelta: '',
          metadata: {
            objectGraph: {
              roots: [
                { variable: 'head', refId: 'obj-1' },
                { variable: 'tRoot', refId: 't-1' },
              ],
              nodes: {
                'obj-1': {
                  refId: 'obj-1',
                  typeName: 'CNode',
                  fields: { data: 5, link: { refId: 'obj-2', typeName: 'CNode' } },
                },
                'obj-2': { refId: 'obj-2', typeName: 'CNode', fields: { data: 5, link: null } },
                't-1': {
                  refId: 't-1',
                  typeName: 'Tree',
                  fields: { val: 1, left: { refId: 't-2', typeName: 'Tree' }, right: null },
                },
                't-2': {
                  refId: 't-2',
                  typeName: 'Tree',
                  fields: { val: 2, left: { refId: 't-1', typeName: 'Tree' }, right: null },
                },
              },
            },
          },
        },
      ],
      1,
    );
    const customPanels = registry.resolvePanels({
      ...graphSnap,
      customMapping: { nextField: 'link' },
    });
    const ogVm = customPanels.find((p) => p.id === 'object-graph-linked')!.viewModel as {
      linkedChains: Array<{ nodeRefIds: string[] }>;
    };
    expect(ogVm.linkedChains[0]!.nodeRefIds).toEqual(['obj-1', 'obj-2']);
    const treeVm = customPanels.find((p) => p.id === 'tree-heap')!.viewModel as {
      trees: Array<{ cycleDetected?: boolean; compatibilityWarning?: string }>;
    };
    expect(treeVm.trees[0]!.cycleDetected).toBe(true);
    expect(treeVm.trees[0]!.compatibilityWarning).toContain('Object Graph');

    // EC-06-04 + EC-06-05 + EC-08-06: OOB pointers (-1, length), UTF-16 emoji offsets, DP zero write
    const mixSnap = reconstructSnapshot(
      [
        {
          schemaVersion: '1.0',
          executionId: 's19-mix',
          step: 1,
          event: 'VARIABLE_CREATE',
          source: { file: 'Main.java', line: 2 },
          changes: [
            { variable: 'nums', newValue: [10, 20] },
            { variable: 'lo', newValue: -1 },
            { variable: 'hi', newValue: 2 },
            { variable: 'txt', newValue: '😀தமிழ்' },
            { variable: 'dp', newValue: [[5, 9]] },
          ],
          callStack: [],
          outputDelta: '',
        },
        {
          schemaVersion: '1.0',
          executionId: 's19-mix',
          step: 2,
          event: 'VARIABLE_UPDATE',
          source: { file: 'Main.java', line: 5 },
          changes: [{ variable: 'dp', previousValue: [[5, 9]], newValue: [[0, 9]] }],
          callStack: [],
          outputDelta: '',
        },
      ],
      2,
    );
    const mixPanels = registry.resolvePanels(mixSnap);
    const arrVm = mixPanels.find((p) => p.id === 'array-sequence')!.viewModel as {
      arrays: Array<{ boundaryMarkers?: Array<{ name: string; index: number }> }>;
    };
    expect(arrVm.arrays[0]!.boundaryMarkers).toEqual([
      { name: 'lo', index: -1 },
      { name: 'hi', index: 2 },
    ]);
    const strVm = mixPanels.find((p) => p.id === 'string-tiles')!.viewModel as {
      strings: Array<{
        utf16Tiles?: Array<{ char: string; utf16Start: number; utf16End: number }>;
      }>;
    };
    // Surrogate emoji takes UTF-16 indices 0..1, next char starts at UTF-16 offset 2
    expect(strVm.strings[0]!.utf16Tiles?.[0]).toEqual({ char: '😀', utf16Start: 0, utf16End: 1 });
    expect(strVm.strings[0]!.utf16Tiles?.[1]?.utf16Start).toBe(2);

    const dpVm = mixPanels.find((p) => p.id === 'dp-table')!.viewModel as {
      tables: Array<{ writtenZeroCells?: Array<[number, number]> }>;
    };
    expect(dpVm.tables[0]!.writtenZeroCells).toEqual([[0, 0]]);
  });

  it('tracks variable types, out-of-scope exit values, previous line, and condition evaluations', () => {
    const snap = reconstructSnapshot(
      [
        {
          schemaVersion: '1.0',
          executionId: 'cond-1',
          step: 1,
          event: 'VARIABLE_CREATE',
          source: { file: 'Main.java', line: 3 },
          changes: [{ variable: 'n', typeName: 'int', newValue: 4 }],
          callStack: [],
          outputDelta: '',
        },
        {
          schemaVersion: '1.0',
          executionId: 'cond-1',
          step: 2,
          event: 'VARIABLE_REMOVE',
          source: { file: 'Main.java', line: 10 },
          changes: [{ variable: 'i', typeName: 'int', previousValue: 4, removed: true }],
          callStack: [],
          outputDelta: '',
          metadata: {
            lastEvaluatedVariables: { i: { value: 5, typeName: 'int', line: 4 } },
            condition: {
              scopeLabel: 'Outer loop',
              expression: 'i <= n',
              evaluatedExpression: '5 <= 4',
              leftOperand: 5,
              operator: '<=',
              rightOperand: 4,
              result: false,
            },
          },
        },
      ],
      2,
    );

    expect(snap.previousSource?.line).toBe(3);
    expect(snap.activeSource?.line).toBe(10);
    expect(snap.variables['n']).toBe(4);
    expect(snap.variableTypes['n']).toBe('int');
    expect('i' in snap.variables).toBe(false);
    expect(snap.outOfScopeVariables['i']).toEqual({
      name: 'i',
      value: 5,
      typeName: 'int',
      line: 4,
      step: 2,
    });
    expect(snap.activeCondition?.evaluatedExpression).toBe('5 <= 4');
    expect(snap.activeCondition?.result).toBe(false);
  });
});
