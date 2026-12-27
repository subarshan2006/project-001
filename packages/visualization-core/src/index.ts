import type {
  SourceLocation,
  StackFrame,
  TraceEventType,
  UniversalTraceEvent,
  VariableChange,
} from '@codelens/trace-schema';

export const SUPPORTED_PLAYBACK_SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4, 8] as const;
export type PlaybackSpeed = (typeof SUPPORTED_PLAYBACK_SPEEDS)[number];

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'completed';

export interface BranchEventRecord {
  step: number;
  line: number;
  condition: string;
  taken: boolean;
}

export interface ConditionEvaluationRecord {
  step: number;
  line: number;
  scopeLabel: string;
  expression: string;
  evaluatedExpression?: string;
  leftOperand?: unknown;
  operator?: string;
  rightOperand?: unknown;
  result: boolean;
  loopId?: string;
}

export interface OutOfScopeVariableRecord {
  name: string;
  value: unknown;
  typeName?: string;
  line: number;
  step: number;
}

export interface VariableStateRecord {
  key: string;
  name: string;
  typeName?: string;
  currentValue: unknown;
  previousValue?: unknown;
  status: 'created' | 'updated' | 'unchanged' | 'out_of_scope';
  inScope: boolean;
  frameId: string;
  methodName: string;
  line: number;
}

export interface LoopStateRecord {
  loopId: string;
  kind: 'for' | 'while' | 'do-while' | 'enhanced-for';
  line: number;
  depth: number;
  condition: string;
  iteration: number;
  active: boolean;
}

export interface ArithmeticEventRecord {
  step: number;
  line: number;
  expression: string;
  operator: string;
  leftOperand?: unknown;
  rightOperand?: unknown;
  result: unknown;
  targetVariable?: string;
}

export interface ConsoleReadRecord {
  step: number;
  line: number;
  method: string;
  value: unknown;
}

export interface ArrayIndexMarker {
  name: string;
  index: number;
}

export interface ArraySequenceViewItem {
  name: string;
  elements: unknown[];
  isNumeric: boolean;
  prefixSums: number[];
  changedIndices: number[];
  accessedIndices: number[];
  indexMarkers: ArrayIndexMarker[];
  boundaryMarkers?: ArrayIndexMarker[];
  slidingWindow: { leftName: string; rightName: string; start: number; end: number } | null;
}

export interface StringTileViewItem {
  name: string;
  value: string;
  chars: string[];
  utf16Tiles?: Array<{ char: string; utf16Start: number; utf16End: number }>;
  changed: boolean;
  activeIndices: number[];
  indexMarkers: ArrayIndexMarker[];
  substringRange: [number, number] | null;
}

export interface MatrixGridViewItem {
  name: string;
  rows: Array<unknown[] | null>;
  nullRowIndices?: number[];
  changedCells: Array<[number, number]>;
  accessedCells: Array<[number, number]>;
  activeRow: number | null;
  activeCol: number | null;
}

export interface CustomStructureMapping {
  nextField?: string;
  prevField?: string;
  valueField?: string;
  explicitGraphMatrixVars?: string[];
  viewOverride?: 'auto' | 'matrix' | 'graph' | 'tree' | 'linked';
}

export interface RawObjectRef {
  refId: string;
  typeName: string;
}

export interface RawObjectGraphNode {
  refId: string;
  typeName: string;
  fields: Record<string, unknown>;
}

export interface RawObjectGraph {
  nodes: Record<string, RawObjectGraphNode>;
  roots: Array<{ variable: string; refId: string }>;
}

export interface LinkedListChainItem {
  rootVariables: string[];
  kind: 'singly' | 'doubly' | 'circular';
  nodeRefIds: string[];
  cycleTargetRefId: string | null;
  endsWithNull: boolean;
}

export interface ObjectGraphViewModel {
  graph: RawObjectGraph;
  linkedChains: LinkedListChainItem[];
  aliasesByRefId: Record<string, string[]>;
}

export type CollectionKind =
  'stack' | 'queue' | 'deque' | 'arraylist' | 'hashmap' | 'hashset' | 'heap';

export interface CollectionViewItem {
  name: string;
  refId: string;
  typeName: string;
  kind: CollectionKind;
  items: unknown[];
  entries: Array<{ key: unknown; value: unknown }>;
  capacity?: number;
  bucketCount?: number;
  aliasedWith: string[];
}

export interface TreeLayoutNode {
  id: string;
  label: string;
  x: number;
  y: number;
  parentId: string | null;
  side: 'root' | 'left' | 'right';
  pointedBy: string[];
}

export interface BinaryTreeViewItem {
  id: string;
  title: string;
  kind: 'binary-tree' | 'heap';
  nodes: TreeLayoutNode[];
  cycleDetected?: boolean;
  compatibilityWarning?: string;
}

export interface GraphNodeItem {
  id: string;
  label: string;
  visited: boolean;
  current: boolean;
  inQueueOrStack: boolean;
}

export interface GraphEdgeItem {
  id: string;
  source: string;
  target: string;
  weight?: number;
}

export interface GraphViewModel {
  sourceVariable: string;
  representation: 'adjacency-list' | 'adjacency-matrix';
  directed: boolean;
  weighted: boolean;
  nodes: GraphNodeItem[];
  edges: GraphEdgeItem[];
  visitedNodes: string[];
  frontierItems: unknown[];
  currentNode: string | null;
}

export interface CallTreeNode {
  id: string;
  parentId: string | null;
  methodName: string;
  args: Record<string, unknown>;
  returnValue?: unknown;
  returned: boolean;
  line: number;
  depth: number;
}

export interface ExecutionSnapshot {
  index: number;
  step: number;
  activeEvent: UniversalTraceEvent | null;
  activeSource: SourceLocation | null;
  previousSource: SourceLocation | null;
  variables: Record<string, unknown>;
  variableTypes: Record<string, string>;
  outOfScopeVariables: Record<string, OutOfScopeVariableRecord>;
  changedVariables: Record<string, VariableChange>;
  callStack: StackFrame[];
  callTree: CallTreeNode[];
  activeCallIds: string[];
  stdout: string;
  stderr: string;
  consoleInputs: ConsoleReadRecord[];
  activeLoops: LoopStateRecord[];
  recentBranches: BranchEventRecord[];
  activeCondition: ConditionEvaluationRecord | null;
  evaluatedConditions: ConditionEvaluationRecord[];
  recentArithmetic: ArithmeticEventRecord[];
  objectGraph: RawObjectGraph | null;
  activeException: { message: string; source: SourceLocation } | null;
  unsupportedNotices: string[];
  customMapping?: CustomStructureMapping;
}

export interface VisualizerAdapter<TViewModel = unknown> {
  readonly id: string;
  readonly label: string;
  readonly priority: number;
  readonly isFallback?: boolean;
  supports(snapshot: ExecutionSnapshot): boolean;
  buildViewModel(snapshot: ExecutionSnapshot): TViewModel;
}

export interface ResolvedVisualizationPanel<TViewModel = unknown> {
  id: string;
  label: string;
  isFallback: boolean;
  viewModel: TViewModel;
}

export interface TimelineEntry {
  index: number;
  step: number;
  event: TraceEventType;
  line: number;
  hasOutput: boolean;
  hasChange: boolean;
  isCheckpoint: boolean;
}

function isPrimitiveArray(arr: unknown[]): boolean {
  if (arr.length === 0) return true;
  const sampleStep = Math.max(1, Math.floor(arr.length / 16));
  for (let i = 0; i < arr.length; i += sampleStep) {
    const v = arr[i];
    if (v !== null && typeof v === 'object') return false;
  }
  return arr.every((v) => v === null || typeof v !== 'object');
}

function deepCloneValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    // Structural sharing for large primitive arrays (e.g., 100,000-element arrays)
    // since trace snapshots replace array values rather than mutating them in-place.
    if (value.length > 128 && isPrimitiveArray(value)) {
      return value;
    }
    return value.map((item) => deepCloneValue(item));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = deepCloneValue(v);
  }
  return out;
}

function deepClone<T>(value: T): T {
  return deepCloneValue(value) as T;
}

function createEmptySnapshot(): ExecutionSnapshot {
  return {
    index: -1,
    step: 0,
    activeEvent: null,
    activeSource: null,
    previousSource: null,
    variables: {},
    variableTypes: {},
    outOfScopeVariables: {},
    changedVariables: {},
    callStack: [],
    callTree: [],
    activeCallIds: [],
    stdout: '',
    stderr: '',
    consoleInputs: [],
    activeLoops: [],
    recentBranches: [],
    activeCondition: null,
    evaluatedConditions: [],
    recentArithmetic: [],
    objectGraph: null,
    activeException: null,
    unsupportedNotices: [],
  };
}

function applyEventToSnapshot(
  state: ExecutionSnapshot,
  evt: UniversalTraceEvent,
  index: number,
): void {
  if (state.activeSource && evt.source.line !== state.activeSource.line) {
    state.previousSource = state.activeSource;
  }
  state.index = index;
  state.step = evt.step;
  state.activeEvent = evt;
  state.activeSource = evt.source;
  state.changedVariables = {};
  state.activeCondition = null;

  if (evt.callStack.length > 0) {
    state.callStack = deepClone(evt.callStack);
  } else if (evt.event === 'PROGRAM_END') {
    state.callStack = [];
  }

  if (evt.event === 'METHOD_CALL' && evt.callStack.length > 0) {
    const top = evt.callStack[0]!;
    if (top.methodName !== 'main') {
      const parentId =
        state.activeCallIds.length > 0
          ? state.activeCallIds[state.activeCallIds.length - 1]!
          : null;
      const callId = `call_${evt.step}`;
      state.callTree = [
        ...state.callTree,
        {
          id: callId,
          parentId,
          methodName: top.methodName,
          args: deepClone(top.locals),
          returned: false,
          line: evt.source.line,
          depth: state.activeCallIds.length,
        },
      ];
      state.activeCallIds = [...state.activeCallIds, callId];
    }
  } else if (evt.event === 'METHOD_RETURN' && state.activeCallIds.length > 0) {
    const finishedId = state.activeCallIds[state.activeCallIds.length - 1]!;
    const retChange = evt.changes.find((c) => c.variable.startsWith('$return('));
    if (retChange) {
      const idx = state.callTree.findIndex((n) => n.id === finishedId);
      if (idx >= 0) {
        const copy = [...state.callTree];
        const prevNode = copy[idx]!;
        copy[idx] = {
          ...prevNode,
          returned: true,
          returnValue: deepClone(retChange.newValue),
        };
        state.callTree = copy;
      }
      state.activeCallIds = state.activeCallIds.slice(0, -1);
    }
  }

  for (const change of evt.changes) {
    state.changedVariables[change.variable] = deepClone(change);
    if (change.typeName) {
      state.variableTypes[change.variable] = change.typeName;
    }
    const isRemoval =
      change.removed === true || (evt.event === 'VARIABLE_REMOVE' && change.newValue === undefined);
    if (isRemoval) {
      const lastVal =
        change.previousValue !== undefined
          ? deepClone(change.previousValue)
          : deepClone(state.variables[change.variable]);
      delete state.variables[change.variable];
      state.outOfScopeVariables[change.variable] = {
        name: change.variable,
        value: lastVal,
        typeName: change.typeName ?? state.variableTypes[change.variable],
        line: evt.source.line,
        step: evt.step,
      };
    } else if (change.newValue !== undefined) {
      delete state.outOfScopeVariables[change.variable];
      state.variables[change.variable] = deepClone(change.newValue);
    }
  }

  if (evt.outputDelta) {
    if (evt.event === 'STDERR') {
      state.stderr += evt.outputDelta;
    } else {
      state.stdout += evt.outputDelta;
    }
  }

  if (evt.event === 'EXCEPTION') {
    const exChange = evt.changes.find((c) => c.variable === '$exception');
    const msg =
      typeof exChange?.newValue === 'string' ? exChange.newValue : 'Runtime exception occurred';
    state.activeException = { message: msg, source: evt.source };
  }

  if (evt.event === 'UNSUPPORTED_OPERATION' && evt.unsupportedReason) {
    if (!state.unsupportedNotices.includes(evt.unsupportedReason)) {
      state.unsupportedNotices.push(evt.unsupportedReason);
    }
  }

  const meta = evt.metadata;
  if (meta) {
    if (meta['variableTypes'] && typeof meta['variableTypes'] === 'object') {
      for (const [k, v] of Object.entries(meta['variableTypes'] as Record<string, unknown>)) {
        if (typeof v === 'string') {
          state.variableTypes[k] = v;
        }
      }
    }

    if (meta['lastEvaluatedVariables'] && typeof meta['lastEvaluatedVariables'] === 'object') {
      for (const [k, raw] of Object.entries(
        meta['lastEvaluatedVariables'] as Record<string, unknown>,
      )) {
        if (raw && typeof raw === 'object') {
          const info = raw as { value?: unknown; typeName?: unknown; line?: unknown };
          state.outOfScopeVariables[k] = {
            name: k,
            value: deepClone(info.value),
            typeName: typeof info.typeName === 'string' ? info.typeName : state.variableTypes[k],
            line: typeof info.line === 'number' ? info.line : evt.source.line,
            step: evt.step,
          };
        }
      }
    }

    if (meta['branch'] && typeof meta['branch'] === 'object') {
      const b = meta['branch'] as { condition?: unknown; taken?: unknown };
      if (typeof b.condition === 'string' && typeof b.taken === 'boolean') {
        state.recentBranches = [
          ...state.recentBranches.slice(-9),
          { step: evt.step, line: evt.source.line, condition: b.condition, taken: b.taken },
        ];
      }
    }

    if (meta['condition'] && typeof meta['condition'] === 'object') {
      const c = meta['condition'] as Partial<ConditionEvaluationRecord>;
      if (typeof c.expression === 'string' && typeof c.result === 'boolean') {
        const record: ConditionEvaluationRecord = {
          step: evt.step,
          line: evt.source.line,
          scopeLabel: typeof c.scopeLabel === 'string' ? c.scopeLabel : 'Condition',
          expression: c.expression,
          evaluatedExpression:
            typeof c.evaluatedExpression === 'string' ? c.evaluatedExpression : undefined,
          leftOperand: c.leftOperand,
          operator: typeof c.operator === 'string' ? c.operator : undefined,
          rightOperand: c.rightOperand,
          result: c.result,
          loopId: typeof c.loopId === 'string' ? c.loopId : undefined,
        };
        state.activeCondition = record;
        state.evaluatedConditions = [...state.evaluatedConditions.slice(-11), record];
      }
    }

    const loopList: Partial<LoopStateRecord>[] = [];
    if (Array.isArray(meta['loopTransitions'])) {
      for (const item of meta['loopTransitions']) {
        if (item && typeof item === 'object') {
          loopList.push(item as Partial<LoopStateRecord>);
        }
      }
    }
    if (meta['loop'] && typeof meta['loop'] === 'object') {
      loopList.push(meta['loop']);
    }

    for (const l of loopList) {
      if (typeof l.loopId === 'string' && typeof l.iteration === 'number') {
        const nextLoop: LoopStateRecord = {
          loopId: l.loopId,
          kind: l.kind ?? 'for',
          line: l.line ?? evt.source.line,
          depth: l.depth ?? 1,
          condition: l.condition ?? '',
          iteration: l.iteration,
          active: l.active ?? true,
        };
        const idx = state.activeLoops.findIndex((item) => item.loopId === nextLoop.loopId);
        if (idx >= 0) {
          const copy = [...state.activeLoops];
          copy[idx] = nextLoop;
          state.activeLoops = copy;
        } else {
          state.activeLoops = [...state.activeLoops, nextLoop];
        }
      }
    }

    if (meta['arithmetic'] && typeof meta['arithmetic'] === 'object') {
      const a = meta['arithmetic'] as Partial<ArithmeticEventRecord>;
      if (typeof a.expression === 'string' && typeof a.operator === 'string') {
        state.recentArithmetic = [
          ...state.recentArithmetic.slice(-7),
          {
            step: evt.step,
            line: evt.source.line,
            expression: a.expression,
            operator: a.operator,
            leftOperand: a.leftOperand,
            rightOperand: a.rightOperand,
            result: a.result,
            targetVariable: a.targetVariable,
          },
        ];
      }
    }

    if (meta['stdinRead'] && typeof meta['stdinRead'] === 'object') {
      const s = meta['stdinRead'] as { method?: unknown; value?: unknown };
      if (typeof s.method === 'string') {
        state.consoleInputs = [
          ...state.consoleInputs,
          { step: evt.step, line: evt.source.line, method: s.method, value: s.value },
        ];
      }
    }

    if (meta['objectGraph'] && typeof meta['objectGraph'] === 'object') {
      const g = meta['objectGraph'] as Partial<RawObjectGraph>;
      if (g.nodes && g.roots) {
        state.objectGraph = deepClone({
          nodes: g.nodes,
          roots: g.roots,
        });
      }
    }
  }
}

/**
 * Language-agnostic event processor and periodic-checkpoint timeline engine.
 * Enables O(checkpointInterval) rewind and timeline scrubbing over real trace events.
 */
export class TraceTimelineEngine {
  private readonly events: readonly UniversalTraceEvent[];
  private readonly checkpointInterval: number;
  private readonly checkpoints = new Map<number, ExecutionSnapshot>();

  constructor(events: readonly UniversalTraceEvent[], checkpointInterval?: number) {
    this.events = events;
    const adaptiveDefault = events.length >= 1000 ? 100 : 25;
    this.checkpointInterval = Math.max(1, checkpointInterval ?? adaptiveDefault);
    this.buildCheckpoints();
  }

  private buildCheckpoints(): void {
    const running = createEmptySnapshot();
    for (let i = 0; i < this.events.length; i++) {
      const evt = this.events[i]!;
      applyEventToSnapshot(running, evt, i);
      if (i % this.checkpointInterval === 0) {
        this.checkpoints.set(i, deepClone(running));
      }
    }
  }

  get totalEvents(): number {
    return this.events.length;
  }

  getCheckpointIndices(): number[] {
    return Array.from(this.checkpoints.keys()).sort((a, b) => a - b);
  }

  getTimelineEntries(): TimelineEntry[] {
    return this.events.map((evt, index) => ({
      index,
      step: evt.step,
      event: evt.event,
      line: evt.source.line,
      hasOutput: Boolean(evt.outputDelta),
      hasChange: evt.changes.length > 0,
      isCheckpoint: this.checkpoints.has(index),
    }));
  }

  getSnapshotAtIndex(targetIndex: number): ExecutionSnapshot {
    if (this.events.length === 0 || targetIndex < 0) {
      return createEmptySnapshot();
    }

    const clamped = Math.min(targetIndex, this.events.length - 1);
    const checkpointIdx = clamped - (clamped % this.checkpointInterval);
    const base = this.checkpoints.get(checkpointIdx);
    const state = base ? deepClone(base) : createEmptySnapshot();
    const startIdx = base ? checkpointIdx + 1 : 0;

    for (let i = startIdx; i <= clamped; i++) {
      applyEventToSnapshot(state, this.events[i]!, i);
    }

    return state;
  }
}

export class GenericStateAdapter implements VisualizerAdapter<{
  variables: Record<string, unknown>;
  changedVariables: Record<string, VariableChange>;
  callStack: StackFrame[];
  stdout: string;
}> {
  readonly id = 'generic-state';
  readonly label = 'Variables, Stack & State';
  readonly priority = 0;
  readonly isFallback = true;

  supports(): boolean {
    return true;
  }

  buildViewModel(snapshot: ExecutionSnapshot) {
    return {
      variables: snapshot.variables,
      changedVariables: snapshot.changedVariables,
      callStack: snapshot.callStack,
      stdout: snapshot.stdout,
    };
  }
}

export class VariablesArithmeticAdapter implements VisualizerAdapter<{
  variables: Array<{
    name: string;
    value: unknown;
    change?: VariableChange;
  }>;
  recentArithmetic: ArithmeticEventRecord[];
}> {
  readonly id = 'variables-arithmetic';
  readonly label = 'Variables & Arithmetic';
  readonly priority = 30;

  supports(snapshot: ExecutionSnapshot): boolean {
    return (
      Object.keys(snapshot.variables).length > 0 ||
      Object.keys(snapshot.changedVariables).length > 0 ||
      snapshot.recentArithmetic.length > 0
    );
  }

  buildViewModel(snapshot: ExecutionSnapshot) {
    const names = new Set([
      ...Object.keys(snapshot.variables),
      ...Object.keys(snapshot.changedVariables),
    ]);
    const variables = Array.from(names).map((name) => ({
      name,
      value: snapshot.variables[name],
      change: snapshot.changedVariables[name],
    }));

    return {
      variables,
      recentArithmetic: snapshot.recentArithmetic,
    };
  }
}

export class ControlFlowLoopAdapter implements VisualizerAdapter<{
  activeLoops: LoopStateRecord[];
  recentBranches: BranchEventRecord[];
}> {
  readonly id = 'control-flow-loops';
  readonly label = 'Branches & Loops';
  readonly priority = 25;

  supports(snapshot: ExecutionSnapshot): boolean {
    return snapshot.activeLoops.length > 0 || snapshot.recentBranches.length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot) {
    return {
      activeLoops: snapshot.activeLoops,
      recentBranches: snapshot.recentBranches,
    };
  }
}

export class ConsolePatternAdapter implements VisualizerAdapter<{
  stdout: string;
  rows: string[];
  stderr: string;
  inputs: ConsoleReadRecord[];
}> {
  readonly id = 'console-pattern';
  readonly label = 'Console & Pattern Output';
  readonly priority = 20;

  supports(snapshot: ExecutionSnapshot): boolean {
    return (
      snapshot.stdout.length > 0 || snapshot.stderr.length > 0 || snapshot.consoleInputs.length > 0
    );
  }

  buildViewModel(snapshot: ExecutionSnapshot) {
    const normalized = snapshot.stdout.replace(/\r\n/g, '\n');
    const rows = normalized.length > 0 ? normalized.split('\n') : [];
    return {
      stdout: snapshot.stdout,
      rows,
      stderr: snapshot.stderr,
      inputs: snapshot.consoleInputs,
    };
  }
}

const POINTER_PAIR_CANDIDATES: Array<[string, string]> = [
  ['left', 'right'],
  ['l', 'r'],
  ['start', 'end'],
  ['low', 'high'],
  ['lo', 'hi'],
];

function extractIntegerMarkers(
  variables: Record<string, unknown>,
  maxLength: number,
): ArrayIndexMarker[] {
  const markers: ArrayIndexMarker[] = [];
  for (const [name, val] of Object.entries(variables)) {
    if (name.startsWith('$')) continue;
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val < maxLength) {
      markers.push({ name, index: val });
    }
  }
  return markers;
}

export class ArraySequenceAdapter implements VisualizerAdapter<{
  arrays: ArraySequenceViewItem[];
}> {
  readonly id = 'array-sequence';
  readonly label = 'Arrays & Sequences';
  readonly priority = 45;

  private get1DArrays(snapshot: ExecutionSnapshot): Array<[string, unknown[]]> {
    return Object.entries(snapshot.variables).filter(
      (entry): entry is [string, unknown[]] =>
        !entry[0].startsWith('$') &&
        Array.isArray(entry[1]) &&
        !entry[1].some((item) => Array.isArray(item)),
    );
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.get1DArrays(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { arrays: ArraySequenceViewItem[] } {
    const meta = snapshot.activeEvent?.metadata;
    const rawAccesses = Array.isArray(meta?.['arrayAccesses'])
      ? (meta['arrayAccesses'] as Array<{ variable?: string; index?: number }>)
      : [];
    const rawUpdates = Array.isArray(meta?.['arrayUpdates'])
      ? (meta['arrayUpdates'] as Array<{ variable?: string; changedIndices?: number[] }>)
      : [];

    const arrays: ArraySequenceViewItem[] = this.get1DArrays(snapshot).map(([name, elements]) => {
      const isNumeric =
        elements.length > 0 &&
        elements.every((el) => typeof el === 'number' && Number.isFinite(el));
      const prefixSums: number[] = [];
      if (isNumeric) {
        let running = 0;
        for (const el of elements) {
          running += el as number;
          prefixSums.push(running);
        }
      }

      const changedSet = new Set<number>();
      const prevVal = snapshot.changedVariables[name]?.previousValue;
      if (Array.isArray(prevVal)) {
        const len = Math.min(prevVal.length, elements.length);
        for (let i = 0; i < len; i++) {
          if (JSON.stringify(prevVal[i]) !== JSON.stringify(elements[i])) {
            changedSet.add(i);
          }
        }
      }
      for (const u of rawUpdates) {
        if (u.variable === name && Array.isArray(u.changedIndices)) {
          for (const idx of u.changedIndices) changedSet.add(idx);
        }
      }

      const accessedIndices = rawAccesses
        .filter((a) => a.variable === name && typeof a.index === 'number')
        .map((a) => a.index as number);

      const indexMarkers = extractIntegerMarkers(snapshot.variables, elements.length);
      const boundaryMarkers: ArrayIndexMarker[] = [];
      for (const [vName, vVal] of Object.entries(snapshot.variables)) {
        if (vName.startsWith('$')) continue;
        if (
          typeof vVal === 'number' &&
          Number.isInteger(vVal) &&
          (vVal === -1 || vVal === elements.length)
        ) {
          boundaryMarkers.push({ name: vName, index: vVal });
        }
      }

      let slidingWindow: ArraySequenceViewItem['slidingWindow'] = null;
      for (const [leftName, rightName] of POINTER_PAIR_CANDIDATES) {
        const lv = snapshot.variables[leftName];
        const rv = snapshot.variables[rightName];
        if (
          typeof lv === 'number' &&
          typeof rv === 'number' &&
          Number.isInteger(lv) &&
          Number.isInteger(rv) &&
          lv >= 0 &&
          rv < elements.length &&
          lv <= rv
        ) {
          slidingWindow = { leftName, rightName, start: lv, end: rv };
          break;
        }
      }

      return {
        name,
        elements,
        isNumeric,
        prefixSums,
        changedIndices: Array.from(changedSet).sort((a, b) => a - b),
        accessedIndices,
        indexMarkers,
        boundaryMarkers,
        slidingWindow,
      };
    });

    return { arrays };
  }
}

export class StringTilesAdapter implements VisualizerAdapter<{ strings: StringTileViewItem[] }> {
  readonly id = 'string-tiles';
  readonly label = 'Strings & Characters';
  readonly priority = 40;

  private getStrings(snapshot: ExecutionSnapshot): Array<[string, string]> {
    return Object.entries(snapshot.variables).filter(
      (entry): entry is [string, string] =>
        !entry[0].startsWith('$') &&
        typeof entry[1] === 'string' &&
        entry[1].length > 0 &&
        entry[1].length <= 120,
    );
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.getStrings(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { strings: StringTileViewItem[] } {
    const meta = snapshot.activeEvent?.metadata;
    const rawFocuses = Array.isArray(meta?.['stringFocuses'])
      ? (meta['stringFocuses'] as Array<{
          variable?: string;
          method?: string;
          indices?: number[];
        }>)
      : [];

    const strings: StringTileViewItem[] = this.getStrings(snapshot).map(([name, value]) => {
      // EC-06-05: Preserve Java UTF-16 code-unit offsets alongside codepoint tiles (Tamil/emoji)
      const utf16Tiles: Array<{ char: string; utf16Start: number; utf16End: number }> = [];
      let utf16Cursor = 0;
      for (const ch of value) {
        utf16Tiles.push({
          char: ch,
          utf16Start: utf16Cursor,
          utf16End: utf16Cursor + ch.length - 1,
        });
        utf16Cursor += ch.length;
      }
      const chars = utf16Tiles.map((t) => t.char);
      const mapUtf16ToTile = (utf16Idx: number): number => {
        const found = utf16Tiles.findIndex(
          (t) => utf16Idx >= t.utf16Start && utf16Idx <= t.utf16End,
        );
        return found >= 0 ? found : Math.min(utf16Idx, Math.max(0, chars.length - 1));
      };

      const activeIndices = new Set<number>();
      let substringRange: [number, number] | null = null;

      for (const f of rawFocuses) {
        if (f.variable !== name || !Array.isArray(f.indices)) continue;
        if (f.method === 'substring' && f.indices.length >= 2) {
          const [s, e] = f.indices;
          if (typeof s === 'number' && typeof e === 'number' && s <= e) {
            substringRange = [
              mapUtf16ToTile(s),
              Math.max(mapUtf16ToTile(s), mapUtf16ToTile(Math.max(s, e - 1))),
            ];
          }
        } else {
          for (const idx of f.indices) {
            if (idx >= 0 && idx < value.length) activeIndices.add(mapUtf16ToTile(idx));
          }
        }
      }

      const indexMarkers = extractIntegerMarkers(snapshot.variables, chars.length);
      if (!substringRange) {
        for (const [leftName, rightName] of POINTER_PAIR_CANDIDATES) {
          const lv = snapshot.variables[leftName];
          const rv = snapshot.variables[rightName];
          if (
            typeof lv === 'number' &&
            typeof rv === 'number' &&
            Number.isInteger(lv) &&
            Number.isInteger(rv) &&
            lv >= 0 &&
            rv < chars.length &&
            lv <= rv
          ) {
            substringRange = [lv, rv];
            break;
          }
        }
      }

      return {
        name,
        value,
        chars,
        utf16Tiles,
        changed: Boolean(snapshot.changedVariables[name]),
        activeIndices: Array.from(activeIndices),
        indexMarkers,
        substringRange,
      };
    });

    return { strings };
  }
}

export class MatrixGridAdapter implements VisualizerAdapter<{ matrices: MatrixGridViewItem[] }> {
  readonly id = 'matrix-grid';
  readonly label = 'Matrices (2D Grids)';
  readonly priority = 48;

  private getMatrices(snapshot: ExecutionSnapshot): Array<[string, Array<unknown[] | null>]> {
    return Object.entries(snapshot.variables).filter(
      (entry): entry is [string, Array<unknown[] | null>] =>
        !entry[0].startsWith('$') &&
        Array.isArray(entry[1]) &&
        entry[1].length > 0 &&
        entry[1].some((row) => Array.isArray(row)) &&
        entry[1].every((row) => row === null || Array.isArray(row)),
    );
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.getMatrices(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { matrices: MatrixGridViewItem[] } {
    const meta = snapshot.activeEvent?.metadata;
    const rawAccesses = Array.isArray(meta?.['arrayAccesses'])
      ? (meta['arrayAccesses'] as Array<{
          variable?: string;
          index?: number;
          secondIndex?: number;
        }>)
      : [];
    const rawUpdates = Array.isArray(meta?.['arrayUpdates'])
      ? (meta['arrayUpdates'] as Array<{
          variable?: string;
          changedCells?: Array<[number, number]>;
        }>)
      : [];

    const matrices: MatrixGridViewItem[] = this.getMatrices(snapshot).map(([name, rows]) => {
      const nullRowIndices: number[] = [];
      rows.forEach((row, r) => {
        if (row === null) nullRowIndices.push(r);
      });

      const changedCells: Array<[number, number]> = [];
      const prev = snapshot.changedVariables[name]?.previousValue;
      if (Array.isArray(prev)) {
        for (let r = 0; r < Math.min(prev.length, rows.length); r++) {
          const pr: unknown = prev[r];
          const nr = rows[r];
          if (Array.isArray(pr) && Array.isArray(nr)) {
            for (let c = 0; c < Math.min(pr.length, nr.length); c++) {
              if (JSON.stringify(pr[c]) !== JSON.stringify(nr[c])) {
                changedCells.push([r, c]);
              }
            }
          }
        }
      }
      for (const u of rawUpdates) {
        if (u.variable === name && Array.isArray(u.changedCells)) {
          for (const cell of u.changedCells) {
            if (
              Array.isArray(cell) &&
              cell.length === 2 &&
              !changedCells.some(([cr, cc]) => cr === cell[0] && cc === cell[1])
            ) {
              changedCells.push([cell[0], cell[1]]);
            }
          }
        }
      }

      const accessedCells: Array<[number, number]> = rawAccesses
        .filter(
          (a) =>
            a.variable === name && typeof a.index === 'number' && typeof a.secondIndex === 'number',
        )
        .map((a) => [a.index!, a.secondIndex!]);

      const rowCandidate =
        snapshot.variables['r'] ?? snapshot.variables['row'] ?? snapshot.variables['i'];
      const colCandidate =
        snapshot.variables['c'] ?? snapshot.variables['col'] ?? snapshot.variables['j'];
      const activeRow =
        typeof rowCandidate === 'number' &&
        Number.isInteger(rowCandidate) &&
        rowCandidate >= 0 &&
        rowCandidate < rows.length
          ? rowCandidate
          : (accessedCells[0]?.[0] ?? null);
      const colCount = Math.max(0, ...rows.map((r) => (Array.isArray(r) ? r.length : 0)));
      const activeCol =
        typeof colCandidate === 'number' &&
        Number.isInteger(colCandidate) &&
        colCandidate >= 0 &&
        colCandidate < colCount
          ? colCandidate
          : (accessedCells[0]?.[1] ?? null);

      return {
        name,
        rows,
        nullRowIndices,
        changedCells,
        accessedCells,
        activeRow,
        activeCol,
      };
    });

    return { matrices };
  }
}

function isObjectRef(val: unknown): val is RawObjectRef {
  return (
    typeof val === 'object' &&
    val !== null &&
    typeof (val as RawObjectRef).refId === 'string' &&
    typeof (val as RawObjectRef).typeName === 'string'
  );
}

export class ObjectGraphLinkedAdapter implements VisualizerAdapter<ObjectGraphViewModel> {
  readonly id = 'object-graph-linked';
  readonly label = 'Object Graph & Linked Lists';
  readonly priority = 52;

  supports(snapshot: ExecutionSnapshot): boolean {
    return snapshot.objectGraph !== null && Object.keys(snapshot.objectGraph.nodes).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): ObjectGraphViewModel {
    const graph = snapshot.objectGraph ?? { nodes: {}, roots: [] };
    const aliasesByRefId: Record<string, string[]> = {};
    for (const root of graph.roots) {
      const list = aliasesByRefId[root.refId] ?? [];
      if (!list.includes(root.variable)) {
        list.push(root.variable);
      }
      aliasesByRefId[root.refId] = list;
    }

    // Recognize linked-list chains (supports default `next` or custom mapped field `EC-05-04`)
    const nextField = snapshot.customMapping?.nextField?.trim() || 'next';
    const prevField = snapshot.customMapping?.prevField?.trim() || 'prev';
    const linkedChains: LinkedListChainItem[] = [];
    const groupedRoots = new Map<string, string[]>();
    for (const root of graph.roots) {
      const node = graph.nodes[root.refId];
      if (!node || !(nextField in node.fields)) continue;
      const nextVal: unknown = node.fields[nextField];
      if (nextVal !== null && !isObjectRef(nextVal)) continue;
      const arr = groupedRoots.get(root.refId) ?? [];
      arr.push(root.variable);
      groupedRoots.set(root.refId, arr);
    }

    for (const [startRefId, rootVariables] of groupedRoots.entries()) {
      const visited = new Set<string>();
      const nodeRefIds: string[] = [];
      let currentRefId: string | null = startRefId;
      let cycleTargetRefId: string | null = null;
      let hasPrev = false;

      while (currentRefId) {
        if (visited.has(currentRefId)) {
          cycleTargetRefId = currentRefId;
          break;
        }
        const node: RawObjectGraphNode | undefined = graph.nodes[currentRefId];
        if (!node) break;
        visited.add(currentRefId);
        nodeRefIds.push(currentRefId);
        if (prevField in node.fields) {
          hasPrev = true;
        }
        const nextVal: unknown = node.fields[nextField];
        currentRefId = isObjectRef(nextVal) ? nextVal.refId : null;
      }

      if (nodeRefIds.length > 0) {
        linkedChains.push({
          rootVariables,
          kind: cycleTargetRefId ? 'circular' : hasPrev ? 'doubly' : 'singly',
          nodeRefIds,
          cycleTargetRefId,
          endsWithNull: cycleTargetRefId === null,
        });
      }
    }

    return {
      graph,
      linkedChains,
      aliasesByRefId,
    };
  }
}

export class CollectionStructuresAdapter implements VisualizerAdapter<{
  collections: CollectionViewItem[];
}> {
  readonly id = 'collection-structures';
  readonly label = 'Collections (Stack, Queue, Map, Set, List)';
  readonly priority = 50;

  private getCollections(snapshot: ExecutionSnapshot): Array<[string, Record<string, unknown>]> {
    return Object.entries(snapshot.variables).filter(
      (entry): entry is [string, Record<string, unknown>] =>
        !entry[0].startsWith('$') &&
        typeof entry[1] === 'object' &&
        entry[1] !== null &&
        typeof (entry[1] as Record<string, unknown>)['$collectionKind'] === 'string',
    );
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.getCollections(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { collections: CollectionViewItem[] } {
    const rawCols = this.getCollections(snapshot);
    const namesByRef = new Map<string, string[]>();
    for (const [name, obj] of rawCols) {
      const refId = typeof obj['refId'] === 'string' ? obj['refId'] : name;
      const list = namesByRef.get(refId) ?? [];
      list.push(name);
      namesByRef.set(refId, list);
    }

    const collections: CollectionViewItem[] = rawCols.map(([name, obj]) => {
      const refId = typeof obj['refId'] === 'string' ? obj['refId'] : name;
      const typeName = typeof obj['typeName'] === 'string' ? obj['typeName'] : 'Collection';
      const kind = obj['$collectionKind'] as CollectionKind;
      const items = Array.isArray(obj['$items']) ? (obj['$items'] as unknown[]) : [];
      const entries = Array.isArray(obj['$entries'])
        ? (obj['$entries'] as Array<{ key: unknown; value: unknown }>)
        : [];
      const capacity = typeof obj['$capacity'] === 'number' ? obj['$capacity'] : undefined;
      const bucketCount = typeof obj['$bucketCount'] === 'number' ? obj['$bucketCount'] : undefined;
      const aliasedWith = (namesByRef.get(refId) ?? []).filter((n) => n !== name);

      return {
        name,
        refId,
        typeName,
        kind,
        items,
        entries,
        capacity,
        bucketCount,
        aliasedWith,
      };
    });

    return { collections };
  }
}

/**
 * Registry mapping observable execution snapshots to synchronized visual panels,
 * always falling back to GenericStateAdapter when no specialized adapter matches.
 */
export class VisualizationRegistry {
  private readonly adapters: VisualizerAdapter[] = [];

  register(adapter: VisualizerAdapter): this {
    const filtered = this.adapters.filter((a) => a.id !== adapter.id);
    filtered.push(adapter);
    filtered.sort((a, b) => b.priority - a.priority);
    this.adapters.length = 0;
    this.adapters.push(...filtered);
    return this;
  }

  resolvePanels(snapshot: ExecutionSnapshot): ResolvedVisualizationPanel[] {
    const specialized = this.adapters.filter((a) => !a.isFallback && a.supports(snapshot));
    const chosen =
      specialized.length > 0
        ? specialized
        : this.adapters.filter((a) => a.isFallback && a.supports(snapshot));

    return chosen.map((adapter) => ({
      id: adapter.id,
      label: adapter.label,
      isFallback: Boolean(adapter.isFallback),
      viewModel: adapter.buildViewModel(snapshot),
    }));
  }
}

function formatTreeLabel(raw: unknown): string {
  if (raw === null || raw === undefined) return 'null';
  if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
    return String(raw);
  }
  return JSON.stringify(raw);
}

export class BinaryTreeHeapAdapter implements VisualizerAdapter<{ trees: BinaryTreeViewItem[] }> {
  readonly id = 'tree-heap';
  readonly label = 'Trees & Binary Heaps';
  readonly priority = 54;

  private extractHeaps(snapshot: ExecutionSnapshot): Array<[string, unknown[]]> {
    const heaps: Array<[string, unknown[]]> = [];
    for (const [name, val] of Object.entries(snapshot.variables)) {
      if (
        !name.startsWith('$') &&
        typeof val === 'object' &&
        val !== null &&
        (val as Record<string, unknown>)['$collectionKind'] === 'heap' &&
        Array.isArray((val as Record<string, unknown>)['$items'])
      ) {
        heaps.push([name, (val as Record<string, unknown>)['$items'] as unknown[]]);
      }
    }
    return heaps;
  }

  private extractTreeRoots(snapshot: ExecutionSnapshot): Array<{
    rootRefId: string;
    rootVars: string[];
  }> {
    if (!snapshot.objectGraph) return [];
    const byRoot = new Map<string, string[]>();
    for (const r of snapshot.objectGraph.roots) {
      const node = snapshot.objectGraph.nodes[r.refId];
      if (!node) continue;
      if ('left' in node.fields && 'right' in node.fields) {
        const list = byRoot.get(r.refId) ?? [];
        if (!list.includes(r.variable)) list.push(r.variable);
        byRoot.set(r.refId, list);
      }
    }
    return Array.from(byRoot.entries()).map(([rootRefId, rootVars]) => ({ rootRefId, rootVars }));
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.extractHeaps(snapshot).length > 0 || this.extractTreeRoots(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { trees: BinaryTreeViewItem[] } {
    const trees: BinaryTreeViewItem[] = [];

    // 1. Binary Trees / BSTs from objectGraph
    if (snapshot.objectGraph) {
      const graph = snapshot.objectGraph;
      const pointersByRef = new Map<string, string[]>();
      for (const r of graph.roots) {
        const list = pointersByRef.get(r.refId) ?? [];
        if (!list.includes(r.variable)) list.push(r.variable);
        pointersByRef.set(r.refId, list);
      }

      for (const { rootRefId, rootVars } of this.extractTreeRoots(snapshot)) {
        const visited = new Set<string>();
        const activeAncestors = new Set<string>();
        let cycleDetected = false;
        const ordered: Array<{
          refId: string;
          label: string;
          depth: number;
          parentId: string | null;
          side: 'root' | 'left' | 'right';
        }> = [];
        let inorderSlot = 0;
        const xByRef = new Map<string, number>();

        const walkInorder = (
          refId: string | null,
          depth: number,
          parentId: string | null,
          side: 'root' | 'left' | 'right',
        ) => {
          if (!refId) return;
          if (activeAncestors.has(refId) || visited.has(refId)) {
            cycleDetected = true;
            return;
          }
          const node = graph.nodes[refId];
          if (!node) return;
          visited.add(refId);
          activeAncestors.add(refId);

          const leftVal = node.fields['left'];
          const rightVal = node.fields['right'];
          const leftRef = isObjectRef(leftVal) ? leftVal.refId : null;
          const rightRef = isObjectRef(rightVal) ? rightVal.refId : null;

          walkInorder(leftRef, depth + 1, refId, 'left');

          const x = inorderSlot++;
          xByRef.set(refId, x);
          const labelKey = ['val', 'value', 'key', 'data'].find((k) => k in node.fields);
          const labelRaw = labelKey ? node.fields[labelKey] : refId;
          ordered.push({
            refId,
            label: formatTreeLabel(labelRaw),
            depth,
            parentId,
            side,
          });

          walkInorder(rightRef, depth + 1, refId, 'right');
          activeAncestors.delete(refId);
        };

        walkInorder(rootRefId, 0, null, 'root');
        if (ordered.length > 0) {
          trees.push({
            id: `tree-${rootRefId}`,
            title: `${rootVars.join(', ')} (@${rootRefId})`,
            kind: 'binary-tree',
            cycleDetected,
            compatibilityWarning: cycleDetected
              ? 'Cycle or shared child detected; switch to Object Graph view to inspect all references.'
              : undefined,
            nodes: ordered.map((item) => ({
              id: item.refId,
              label: item.label,
              x: xByRef.get(item.refId) ?? 0,
              y: item.depth,
              parentId: item.parentId,
              side: item.side,
              pointedBy: pointersByRef.get(item.refId) ?? [],
            })),
          });
        }
      }
    }

    // 2. Binary Heaps from PriorityQueue
    for (const [name, items] of this.extractHeaps(snapshot)) {
      if (items.length === 0) continue;
      let inorderSlot = 0;
      const xByIdx = new Map<number, number>();
      const depthByIdx = new Map<number, number>();

      const inorderHeap = (idx: number, depth: number) => {
        if (idx >= items.length) return;
        inorderHeap(2 * idx + 1, depth + 1);
        xByIdx.set(idx, inorderSlot++);
        depthByIdx.set(idx, depth);
        inorderHeap(2 * idx + 2, depth + 1);
      };
      inorderHeap(0, 0);

      const nodes: TreeLayoutNode[] = items.map((val, idx) => {
        const parentIdx = idx === 0 ? null : Math.floor((idx - 1) / 2);
        return {
          id: `${name}-${idx}`,
          label: formatTreeLabel(val),
          x: xByIdx.get(idx) ?? idx,
          y: depthByIdx.get(idx) ?? 0,
          parentId: parentIdx !== null ? `${name}-${parentIdx}` : null,
          side: idx === 0 ? 'root' : idx % 2 === 1 ? 'left' : 'right',
          pointedBy: idx === 0 ? ['peek'] : [],
        };
      });

      trees.push({
        id: `heap-${name}`,
        title: `Heap: ${name}`,
        kind: 'heap',
        nodes,
      });
    }

    return { trees };
  }
}

export class GraphTraversalAdapter implements VisualizerAdapter<GraphViewModel> {
  readonly id = 'graph-traversal';
  readonly label = 'Graph & Traversal State';
  readonly priority = 53;

  private findGraphSource(snapshot: ExecutionSnapshot): {
    name: string;
    representation: 'adjacency-list' | 'adjacency-matrix';
    adjList?: unknown[][];
    matrix?: number[][];
  } | null {
    const preferredNames = ['adj', 'graph', 'edges', 'g'];
    const entries = Object.entries(snapshot.variables).filter(([k]) => !k.startsWith('$'));
    entries.sort((a, b) => {
      const ia = preferredNames.includes(a[0].toLowerCase()) ? 0 : 1;
      const ib = preferredNames.includes(b[0].toLowerCase()) ? 0 : 1;
      return ia - ib;
    });

    for (const [name, val] of entries) {
      // Adjacency list stored as ArrayList<ArrayList<...>>
      if (
        typeof val === 'object' &&
        val !== null &&
        (val as Record<string, unknown>)['$collectionKind'] === 'arraylist' &&
        Array.isArray((val as Record<string, unknown>)['$items'])
      ) {
        const outer = (val as Record<string, unknown>)['$items'] as unknown[];
        if (
          outer.length > 0 &&
          outer.every(
            (row) =>
              Array.isArray(row) ||
              (typeof row === 'object' &&
                row !== null &&
                Array.isArray((row as Record<string, unknown>)['$items'])),
          )
        ) {
          const normalized = outer.map((row) =>
            Array.isArray(row)
              ? (row as unknown[])
              : ((row as Record<string, unknown>)['$items'] as unknown[]),
          );
          return { name, representation: 'adjacency-list', adjList: normalized };
        }
      }

      // Explicit matrix-as-graph rule only (EC-05-01, EC-05-03): never infer graph purely from variable name `graph` or zero-filled matrices
      const explicitVars = snapshot.customMapping?.explicitGraphMatrixVars ?? [];
      const explicitlyMapped = explicitVars.includes(name);
      const isMatrixCandidate =
        Array.isArray(val) &&
        val.length > 0 &&
        val.length <= 20 &&
        val.every(
          (row) =>
            Array.isArray(row) &&
            row.length === val.length &&
            row.every((cell) => cell === null || typeof cell === 'number'),
        );
      if (isMatrixCandidate) {
        const numRows = val as Array<Array<number | null>>;
        const hasNonZeroEdge = numRows.some((row) =>
          row.some((cell) => typeof cell === 'number' && cell !== 0),
        );
        const binaryAdjacency = numRows.every((row) =>
          row.every((cell) => cell === 0 || cell === 1),
        );
        if (
          explicitlyMapped ||
          ((name.toLowerCase() === 'adj' || name.toLowerCase() === 'edges') &&
            hasNonZeroEdge &&
            binaryAdjacency)
        ) {
          return {
            name,
            representation: 'adjacency-matrix',
            matrix: numRows as number[][],
          };
        }
      }
    }
    return null;
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.findGraphSource(snapshot) !== null;
  }

  buildViewModel(snapshot: ExecutionSnapshot): GraphViewModel {
    const src = this.findGraphSource(snapshot)!;
    const rawEdges: Array<{ source: string; target: string; weight?: number }> = [];
    let nodeCount = 0;
    let weighted = false;

    if (src.representation === 'adjacency-list' && src.adjList) {
      nodeCount = src.adjList.length;
      for (let u = 0; u < src.adjList.length; u++) {
        const neighbors = src.adjList[u] ?? [];
        for (const nb of neighbors) {
          if (typeof nb === 'number' && Number.isInteger(nb)) {
            rawEdges.push({ source: String(u), target: String(nb) });
          } else if (Array.isArray(nb) && nb.length >= 2 && typeof nb[0] === 'number') {
            weighted = true;
            rawEdges.push({
              source: String(u),
              target: String(nb[0]),
              weight: typeof nb[1] === 'number' ? nb[1] : undefined,
            });
          }
        }
      }
    } else if (src.representation === 'adjacency-matrix' && src.matrix) {
      nodeCount = src.matrix.length;
      const usesNullSentinel = src.matrix.some((row) => row.some((cell) => cell === null));
      for (let r = 0; r < nodeCount; r++) {
        for (let c = 0; c < nodeCount; c++) {
          const w: number | null | undefined = src.matrix[r]?.[c];
          if (usesNullSentinel) {
            if (typeof w === 'number') {
              weighted = true;
              rawEdges.push({ source: String(r), target: String(c), weight: w });
            }
          } else if (typeof w === 'number' && w !== 0) {
            if (w !== 1) weighted = true;
            rawEdges.push({
              source: String(r),
              target: String(c),
              weight: w !== 1 ? w : undefined,
            });
          }
        }
      }
    }

    const edgePairSet = new Set(rawEdges.map((e) => `${e.source}->${e.target}`));
    const directed = rawEdges.some((e) => !edgePairSet.has(`${e.target}->${e.source}`));

    // Visited state from boolean[] or HashSet
    const visitedSet = new Set<string>();
    const visVar = snapshot.variables['visited'] ?? snapshot.variables['vis'];
    if (Array.isArray(visVar)) {
      visVar.forEach((v, idx) => {
        if (v === true) visitedSet.add(String(idx));
      });
    } else if (
      typeof visVar === 'object' &&
      visVar !== null &&
      Array.isArray((visVar as Record<string, unknown>)['$items'])
    ) {
      for (const item of (visVar as Record<string, unknown>)['$items'] as unknown[]) {
        if (typeof item === 'number' || typeof item === 'string') {
          visitedSet.add(String(item));
        }
      }
    }

    // Frontier queue/stack items
    let frontierItems: unknown[] = [];
    for (const qName of ['q', 'queue', 'bfsQueue', 'st', 'stack', 'deque']) {
      const qVal = snapshot.variables[qName];
      if (
        typeof qVal === 'object' &&
        qVal !== null &&
        Array.isArray((qVal as Record<string, unknown>)['$items'])
      ) {
        frontierItems = (qVal as Record<string, unknown>)['$items'] as unknown[];
        break;
      }
    }
    const frontierSet = new Set(frontierItems.map((x) => String(x)));

    let currentNode: string | null = null;
    for (const curName of ['u', 'curr', 'node', 'current']) {
      const val = snapshot.variables[curName];
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val < nodeCount) {
        currentNode = String(val);
        break;
      }
    }

    const nodes: GraphNodeItem[] = Array.from({ length: nodeCount }, (_, idx) => {
      const id = String(idx);
      return {
        id,
        label: id,
        visited: visitedSet.has(id),
        current: currentNode === id,
        inQueueOrStack: frontierSet.has(id),
      };
    });

    const edges: GraphEdgeItem[] = [];
    const seenUndirected = new Set<string>();
    for (const e of rawEdges) {
      if (!directed) {
        const key = e.source < e.target ? `${e.source}-${e.target}` : `${e.target}-${e.source}`;
        if (seenUndirected.has(key)) continue;
        seenUndirected.add(key);
      }
      edges.push({
        id: `${e.source}->${e.target}`,
        source: e.source,
        target: e.target,
        weight: e.weight,
      });
    }

    return {
      sourceVariable: src.name,
      representation: src.representation,
      directed,
      weighted,
      nodes,
      edges,
      visitedNodes: Array.from(visitedSet),
      frontierItems,
      currentNode,
    };
  }
}

export class RecursionCallTreeAdapter implements VisualizerAdapter<{
  nodes: CallTreeNode[];
  activeCallIds: string[];
}> {
  readonly id = 'recursion-call-tree';
  readonly label = 'Recursion Call Tree';
  readonly priority = 35;

  supports(snapshot: ExecutionSnapshot): boolean {
    return snapshot.callTree.length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot) {
    return {
      nodes: snapshot.callTree,
      activeCallIds: snapshot.activeCallIds,
    };
  }
}

import {
  BacktrackingBoardAdapter,
  BitManipulationAdapter,
  DpTableAdapter,
  DsuForestAdapter,
  SegmentFenwickAdapter,
  TrieAdapter,
} from './advancedAdapters.js';

export * from './advancedAdapters.js';

export function createDefaultVisualizationRegistry(): VisualizationRegistry {
  return new VisualizationRegistry()
    .register(new BinaryTreeHeapAdapter())
    .register(new GraphTraversalAdapter())
    .register(new ObjectGraphLinkedAdapter())
    .register(new TrieAdapter())
    .register(new CollectionStructuresAdapter())
    .register(new DpTableAdapter())
    .register(new MatrixGridAdapter())
    .register(new BacktrackingBoardAdapter())
    .register(new DsuForestAdapter())
    .register(new ArraySequenceAdapter())
    .register(new SegmentFenwickAdapter())
    .register(new StringTilesAdapter())
    .register(new RecursionCallTreeAdapter())
    .register(new BitManipulationAdapter())
    .register(new VariablesArithmeticAdapter())
    .register(new ControlFlowLoopAdapter())
    .register(new ConsolePatternAdapter())
    .register(new GenericStateAdapter());
}

export interface TraceVariableDiff {
  variable: string;
  baseValue: unknown;
  candidateValue: unknown;
}

export interface TraceComparisonResult {
  baseSteps: number;
  candidateSteps: number;
  baseStdout: string;
  candidateStdout: string;
  stdoutChanged: boolean;
  variableDiffs: TraceVariableDiff[];
}

export function compareTraces(
  baseEvents: readonly UniversalTraceEvent[],
  candidateEvents: readonly UniversalTraceEvent[],
): TraceComparisonResult {
  const baseSnap =
    baseEvents.length > 0
      ? new TraceTimelineEngine(baseEvents).getSnapshotAtIndex(baseEvents.length - 1)
      : createEmptySnapshot();
  const candSnap =
    candidateEvents.length > 0
      ? new TraceTimelineEngine(candidateEvents).getSnapshotAtIndex(candidateEvents.length - 1)
      : createEmptySnapshot();

  const keys = new Set([...Object.keys(baseSnap.variables), ...Object.keys(candSnap.variables)]);
  const variableDiffs: TraceVariableDiff[] = [];
  for (const key of keys) {
    const bv = baseSnap.variables[key];
    const cv = candSnap.variables[key];
    if (JSON.stringify(bv) !== JSON.stringify(cv)) {
      variableDiffs.push({ variable: key, baseValue: bv, candidateValue: cv });
    }
  }

  return {
    baseSteps: baseEvents.length,
    candidateSteps: candidateEvents.length,
    baseStdout: baseSnap.stdout,
    candidateStdout: candSnap.stdout,
    stdoutChanged: baseSnap.stdout !== candSnap.stdout,
    variableDiffs,
  };
}

/**
 * Reconstructs an observable snapshot up to targetStep without fabricating unobserved values.
 */
export function reconstructSnapshot(
  events: readonly UniversalTraceEvent[],
  targetStep: number,
): ExecutionSnapshot {
  const state = createEmptySnapshot();
  for (let i = 0; i < events.length; i++) {
    const evt = events[i]!;
    if (evt.step > targetStep) {
      break;
    }
    applyEventToSnapshot(state, evt, i);
  }
  return state;
}

export interface DeduplicatedTraceResult {
  events: UniversalTraceEvent[];
  lastContiguousSeq: number;
  hasGap: boolean;
  missingSteps: number[];
}

/**
 * EC-09-04: Deduplicates by attempt/step sequence and detects sequence gaps before replay.
 */
export function deduplicateAndOrderEvents(
  rawEvents: readonly UniversalTraceEvent[],
  attemptId?: string,
): DeduplicatedTraceResult {
  const byStep = new Map<number, UniversalTraceEvent>();
  for (const evt of rawEvents) {
    if (attemptId && evt.attemptId && evt.attemptId !== attemptId) {
      continue;
    }
    if (!byStep.has(evt.step)) {
      byStep.set(evt.step, evt);
    }
  }
  const ordered = Array.from(byStep.values()).sort((a, b) => a.step - b.step);
  const missingSteps: number[] = [];
  let expected = 1;
  let lastContiguousSeq = 0;
  let gapEncountered = false;

  for (const evt of ordered) {
    while (expected < evt.step) {
      missingSteps.push(expected);
      gapEncountered = true;
      expected += 1;
    }
    if (!gapEncountered && evt.step === expected) {
      lastContiguousSeq = evt.step;
    }
    expected = evt.step + 1;
  }

  return {
    events: ordered,
    lastContiguousSeq,
    hasGap: missingSteps.length > 0,
    missingSteps,
  };
}
