import type {
  ExecutionTraceDocument,
  SourceLocation,
  StackFrame,
  TraceEventType,
  UniversalTraceEvent,
  VariableChange,
} from '@codelens/trace-schema';
import type {
  ConditionEvaluationRecord,
  ExecutionSnapshot,
  LoopStateRecord,
  OutOfScopeVariableRecord,
  PlaybackSpeed,
  PlaybackStatus,
} from '@codelens/visualization-core';
import type { ElementVisualState } from './visualization.types';

export type {
  ConditionEvaluationRecord,
  ExecutionSnapshot,
  ExecutionTraceDocument,
  LoopStateRecord,
  OutOfScopeVariableRecord,
  PlaybackSpeed,
  PlaybackStatus,
  SourceLocation,
  StackFrame,
  TraceEventType,
  UniversalTraceEvent,
  VariableChange,
};

export interface VariableCardView {
  key: string;
  name: string;
  scopeBadge: string;
  typeName: string;
  value: unknown;
  previousValue: unknown;
  changed: boolean;
  changeKind: 'created' | 'updated' | 'unchanged' | 'out_of_scope';
  inScope: boolean;
  frameId: string;
  methodName: string;
  line?: number;
}

export interface ConditionCardView {
  id: string;
  scopeLabel: string;
  expression: string;
  evaluatedExpression: string;
  result: boolean;
  line: number;
  isCurrentStep: boolean;
  explanation: string;
}

export interface PatternCell3D {
  key: string;
  row: number;
  col: number;
  token: string;
  emittedStep: number;
  state: ElementVisualState;
  justCreated: boolean;
}

export interface PatternCharCell {
  key: string;
  row: number;
  col: number;
  char: string;
  kind: 'char' | 'space' | 'tab';
  emittedStep: number;
  state: ElementVisualState;
  justCreated: boolean;
}

export interface PatternRawLine {
  row: number;
  chars: PatternCharCell[];
  endedWithNewline: boolean;
  isBlank: boolean;
}

export interface PatternLatestWrite {
  step: number;
  row: number;
  col: number;
  delta: string;
  line: number;
}

export interface PatternGridState {
  cells: PatternCell3D[];
  rawLines: PatternRawLine[];
  rows: number;
  cols: number;
  cursorRow: number;
  cursorCol: number;
  rawCursorRow: number;
  rawCursorCol: number;
  justNewlined: boolean;
  hasAnyOutputEvent: boolean;
  stdout: string;
  latestWrite: PatternLatestWrite | null;
}

export interface TraceIngestReport {
  valid: boolean;
  schemaVersion: string;
  executionId: string;
  attemptId: string | null;
  sourceHash: string;
  inputHash: string | null;
  coverageStatus: 'off' | 'recording' | 'complete' | 'truncated' | 'unsupported' | 'failed' | 'incomplete';
  hasSequenceGap: boolean;
  missingSteps: number[];
  lastContiguousSeq: number;
  errors: string[];
}

export interface ProcessedStepView {
  snapshot: ExecutionSnapshot;
  variables: VariableCardView[];
  conditions: ConditionCardView[];
  pattern: PatternGridState;
  explanation: string;
  currentLine: number | null;
  previousLine: number | null;
  currentIterationText: string;
  stepSummary: string;
}
