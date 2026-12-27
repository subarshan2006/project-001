import { ExecutionTraceDocumentSchema, type UniversalTraceEvent } from '@codelens/trace-schema';
import { deduplicateAndOrderEvents } from '@codelens/visualization-core';
import type {
  ConditionCardView,
  ExecutionSnapshot,
  ExecutionTraceDocument,
  PatternCell3D,
  PatternCharCell,
  PatternGridState,
  PatternLatestWrite,
  PatternRawLine,
  ProcessedStepView,
  TraceIngestReport,
  VariableCardView,
} from '../types/execution.types';

/**
 * Parses and validates an incoming trace payload strictly against Universal Trace Schema v1.0.
 */
export function validateTraceDocument(raw: unknown): ExecutionTraceDocument | null {
  const parsed = ExecutionTraceDocumentSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Validates schema version, run/attempt identity, source/input versions,
 * sequence contiguity, and trace coverage status (Rule 1, V29, V30).
 */
export function ingestAndValidateTrace(raw: unknown): {
  doc: ExecutionTraceDocument | null;
  report: TraceIngestReport;
} {
  const parsed = ExecutionTraceDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      doc: null,
      report: {
        valid: false,
        schemaVersion: 'unknown',
        executionId: 'unknown',
        attemptId: null,
        sourceHash: '',
        inputHash: null,
        coverageStatus: 'failed',
        hasSequenceGap: false,
        missingSteps: [],
        lastContiguousSeq: 0,
        errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      },
    };
  }

  const doc = parsed.data;
  const dedup = deduplicateAndOrderEvents(doc.events, doc.attemptId);
  const coverageStatus: TraceIngestReport['coverageStatus'] = dedup.hasGap
    ? 'incomplete'
    : doc.truncated
      ? 'truncated'
      : (doc.traceCoverage ?? 'complete');

  return {
    doc: {
      ...doc,
      events: dedup.events,
      lastContiguousSeq: dedup.lastContiguousSeq,
    },
    report: {
      valid: true,
      schemaVersion: doc.schemaVersion,
      executionId: doc.executionId,
      attemptId: doc.attemptId ?? null,
      sourceHash: doc.sourceHash,
      inputHash: doc.inputHash ?? null,
      coverageStatus,
      hasSequenceGap: dedup.hasGap,
      missingSteps: dedup.missingSteps,
      lastContiguousSeq: dedup.lastContiguousSeq,
      errors: dedup.hasGap
        ? [`Missing trace steps: ${dedup.missingSteps.slice(0, 8).join(', ')}`]
        : [],
    },
  };
}

/**
 * Splits a single STDOUT outputDelta into displayable 3D block tokens + newline signals
 * strictly preserving actual execution order and user-printed characters.
 */
function tokenizeOutputDelta(
  outputDelta: string,
): Array<{ kind: 'token'; value: string } | { kind: 'newline' }> {
  const items: Array<{ kind: 'token'; value: string } | { kind: 'newline' }> = [];
  const normalized = outputDelta.replace(/\r\n/g, '\n');
  const segments = normalized.split('\n');

  segments.forEach((segment, segIdx) => {
    if (segment.length > 0) {
      const trimmed = segment.trim();
      if (trimmed.length === 0) {
        // Pure spaces (e.g. indentation in pyramid patterns) remain visible blocks
        for (let i = 0; i < Math.min(segment.length, 16); i++) {
          items.push({ kind: 'token', value: '·' });
        }
      } else {
        const spaceParts = trimmed.split(/\s+/).filter(Boolean);
        if (spaceParts.length > 1) {
          for (const part of spaceParts) {
            if (part.length <= 3) {
              items.push({ kind: 'token', value: part });
            } else {
              for (const ch of part) {
                items.push({ kind: 'token', value: ch });
              }
            }
          }
        } else {
          const single = spaceParts[0]!;
          if (single.length <= 2 && /\s$/.test(segment)) {
            items.push({ kind: 'token', value: single });
          } else {
            for (const ch of single) {
              items.push({ kind: 'token', value: ch });
            }
          }
        }
      }
    }
    if (segIdx < segments.length - 1) {
      items.push({ kind: 'newline' });
    }
  });

  return items;
}

/**
 * Reconstructs the 3D block pattern grid progressively up to the specified trace index.
 * Never fabricates stars or predicts future rows: strictly derives every block from STDOUT events.
 */
export function extractPatternGridState(
  events: readonly UniversalTraceEvent[],
  upToIndex: number,
  hasExceptionAtStep = false,
): PatternGridState {
  const cells: PatternCell3D[] = [];
  const rawLines: PatternRawLine[] = [{ row: 0, chars: [], endedWithNewline: false, isBlank: true }];
  let rawRow = 0;
  let rawCol = 0;
  let cursorRow = 0;
  let cursorCol = 0;
  let maxRow = 0;
  let maxCol = 0;
  let justNewlined = false;
  let hasAnyOutputEvent = false;
  let stdout = '';
  let latestWrite: PatternLatestWrite | null = null;

  const ensureRawLine = (rowIdx: number): PatternRawLine => {
    while (rawLines.length <= rowIdx) {
      rawLines.push({
        row: rawLines.length,
        chars: [],
        endedWithNewline: false,
        isBlank: true,
      });
    }
    return rawLines[rowIdx]!;
  };

  const limit = Math.min(events.length - 1, Math.max(-1, upToIndex));
  for (let i = 0; i <= limit; i++) {
    const evt = events[i]!;
    if (!evt.outputDelta) {
      if (i === limit) justNewlined = false;
      continue;
    }

    if (evt.event === 'STDERR') {
      continue;
    }

    hasAnyOutputEvent = true;
    stdout += evt.outputDelta;
    const isCurrent = i === limit;

    // 1. Faithful character-by-character grid for 2D monospace view (V12)
    const normalizedRaw = evt.outputDelta.replace(/\r\n/g, '\n');
    const writeStartRow = rawRow;
    const writeStartCol = rawCol;
    for (const ch of Array.from(normalizedRaw)) {
      if (ch === '\n') {
        const curLine = ensureRawLine(rawRow);
        curLine.endedWithNewline = true;
        rawRow += 1;
        rawCol = 0;
        ensureRawLine(rawRow);
      } else {
        const curLine = ensureRawLine(rawRow);
        const kind: PatternCharCell['kind'] = ch === ' ' ? 'space' : ch === '\t' ? 'tab' : 'char';
        curLine.chars.push({
          key: `raw-r${rawRow}-c${rawCol}-s${evt.step}-${curLine.chars.length}`,
          row: rawRow,
          col: rawCol,
          char: ch,
          kind,
          emittedStep: evt.step,
          state: hasExceptionAtStep && isCurrent ? 'error' : isCurrent ? 'active' : 'completed',
          justCreated: isCurrent,
        });
        curLine.isBlank = false;
        rawCol += 1;
      }
    }
    latestWrite = {
      step: evt.step,
      row: writeStartRow,
      col: writeStartCol,
      delta: evt.outputDelta,
      line: evt.source.line,
    };

    // 2. Tokenized 3D block cells (preserving existing 3D block semantics)
    const tokens = tokenizeOutputDelta(evt.outputDelta);
    let newlineInCurrent = false;

    for (const item of tokens) {
      if (item.kind === 'newline') {
        cursorRow += 1;
        cursorCol = 0;
        newlineInCurrent = true;
      } else {
        const key = `r${cursorRow}-c${cursorCol}-s${evt.step}-${cells.length}`;
        cells.push({
          key,
          row: cursorRow,
          col: cursorCol,
          token: item.value,
          emittedStep: evt.step,
          state: hasExceptionAtStep && isCurrent ? 'error' : isCurrent ? 'active' : 'completed',
          justCreated: isCurrent,
        });
        maxRow = Math.max(maxRow, cursorRow + 1);
        maxCol = Math.max(maxCol, cursorCol + 1);
        cursorCol += 1;
      }
    }

    if (isCurrent) {
      justNewlined = newlineInCurrent;
    }
  }

  return {
    cells,
    rawLines: hasAnyOutputEvent ? rawLines : [],
    rows: Math.max(maxRow, cells.length > 0 ? cursorRow + 1 : 0),
    cols: maxCol,
    cursorRow,
    cursorCol,
    rawCursorRow: hasAnyOutputEvent ? rawRow : 0,
    rawCursorCol: hasAnyOutputEvent ? rawCol : 0,
    justNewlined,
    hasAnyOutputEvent,
    stdout,
    latestWrite,
  };
}

/**
 * Extracts floating live variable cards supporting multi-frame disambiguation,
 * variable types, previous -> current animation state, and out-of-scope last-evaluated values.
 */
export function buildVariableCards(snapshot: ExecutionSnapshot): VariableCardView[] {
  const cards: VariableCardView[] = [];
  const seenKeys = new Set<string>();
  const loopVarLabels = new Map<string, string>();

  // Identify loop depth roles if present in active loop conditions
  for (const loop of snapshot.activeLoops) {
    const label = loop.depth <= 1 ? 'outer' : loop.depth === 2 ? 'inner' : `d${loop.depth}`;
    const match = /\b([A-Za-z_][A-Za-z0-9_]*)\b/.exec(loop.condition);
    if (match?.[1]) {
      loopVarLabels.set(match[1], label);
    }
  }

  const primaryFrame = snapshot.callStack[0];
  const frameCountByName = new Map<string, number>();
  for (const frame of snapshot.callStack) {
    for (const varName of Object.keys(frame.locals)) {
      if (!varName.startsWith('$') && varName !== 'args') {
        frameCountByName.set(varName, (frameCountByName.get(varName) ?? 0) + 1);
      }
    }
  }

  // Active in-scope variables across stack frames (distinguishing identical names cleanly)
  if (snapshot.callStack.length > 0) {
    for (let fIdx = 0; fIdx < snapshot.callStack.length; fIdx++) {
      const frame = snapshot.callStack[fIdx]!;
      const isTop = fIdx === 0;
      for (const [varName, rawVal] of Object.entries(frame.locals)) {
        if (varName.startsWith('$') || varName === 'args') continue;
        const key = `${frame.frameId}:${varName}`;
        seenKeys.add(key);

        const chg = isTop ? snapshot.changedVariables[varName] : undefined;
        const isDuplicateAcrossFrames = (frameCountByName.get(varName) ?? 0) > 1;
        const loopRole = loopVarLabels.get(varName);
        const scopeBadge = isDuplicateAcrossFrames
          ? `${frame.methodName} (#${fIdx + 1})`
          : loopRole
            ? loopRole
            : frame.methodName !== 'main'
              ? frame.methodName
              : 'local';

        cards.push({
          key,
          name: varName,
          scopeBadge,
          typeName: chg?.typeName ?? snapshot.variableTypes[varName] ?? inferDisplayType(rawVal),
          value: rawVal,
          previousValue: chg?.previousValue,
          changed: Boolean(chg),
          changeKind: chg ? (chg.previousValue === undefined ? 'created' : 'updated') : 'unchanged',
          inScope: true,
          frameId: frame.frameId,
          methodName: frame.methodName,
          line: frame.source.line,
        });
      }
    }
  } else {
    for (const [varName, rawVal] of Object.entries(snapshot.variables)) {
      if (varName.startsWith('$') || varName === 'args') continue;
      const chg = snapshot.changedVariables[varName];
      const key = `main:${varName}`;
      seenKeys.add(key);
      cards.push({
        key,
        name: varName,
        scopeBadge: loopVarLabels.get(varName) ?? 'local',
        typeName: chg?.typeName ?? snapshot.variableTypes[varName] ?? inferDisplayType(rawVal),
        value: rawVal,
        previousValue: chg?.previousValue,
        changed: Boolean(chg),
        changeKind: chg ? (chg.previousValue === undefined ? 'created' : 'updated') : 'unchanged',
        inScope: true,
        frameId: primaryFrame?.frameId ?? 'main',
        methodName: primaryFrame?.methodName ?? 'main',
        line: snapshot.activeSource?.line,
      });
    }
  }

  // Recently out-of-scope / last-evaluated variables (explicitly marked out-of-scope)
  for (const [varName, info] of Object.entries(snapshot.outOfScopeVariables)) {
    if (varName.startsWith('$') || varName === 'args') continue;
    if (varName in snapshot.variables) continue;
    const key = `out:${varName}`;
    if (seenKeys.has(key)) continue;
    cards.push({
      key,
      name: varName,
      scopeBadge: 'out of scope',
      typeName: info.typeName ?? inferDisplayType(info.value),
      value: info.value,
      previousValue: undefined,
      changed: info.step === snapshot.step,
      changeKind: 'out_of_scope',
      inScope: false,
      frameId: 'out-of-scope',
      methodName: 'main',
      line: info.line,
    });
  }

  return cards;
}

function inferDisplayType(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return '—';
  if (typeof val === 'number') return Number.isInteger(val) ? 'int' : 'double';
  if (typeof val === 'boolean') return 'boolean';
  if (typeof val === 'string') return 'String';
  if (Array.isArray(val)) return Array.isArray(val[0]) ? 'T[][]' : 'T[]';
  if (typeof val === 'object' && '$kind' in (val as Record<string, unknown>)) {
    const t = (val as Record<string, unknown>)['typeName'];
    return typeof t === 'string' ? t : 'Collection';
  }
  if (typeof val === 'object' && 'typeName' in (val as Record<string, unknown>)) {
    const t = (val as Record<string, unknown>)['typeName'];
    return typeof t === 'string' ? t : 'Object';
  }
  return 'Object';
}

export function buildConditionCards(snapshot: ExecutionSnapshot): ConditionCardView[] {
  const byScope = new Map<string, ConditionCardView>();
  for (const cond of snapshot.evaluatedConditions) {
    const scopeKey = cond.loopId ?? `${cond.scopeLabel}:${cond.line}`;
    const isCurrentStep = cond.step === snapshot.step;
    const evalText = cond.evaluatedExpression ?? cond.expression;
    const explanation = cond.result
      ? `${cond.scopeLabel} condition "${cond.expression}" (${evalText}) is TRUE — entering / continuing body.`
      : `${cond.scopeLabel} condition "${cond.expression}" (${evalText}) is FALSE — exiting ${cond.loopId ? 'loop' : 'branch'}.`;

    byScope.set(scopeKey, {
      id: scopeKey,
      scopeLabel: cond.scopeLabel,
      expression: cond.expression,
      evaluatedExpression: evalText,
      result: cond.result,
      line: cond.line,
      isCurrentStep,
      explanation,
    });
  }

  // Fallback for traces containing only recentBranches without rich condition metadata
  if (byScope.size === 0 && snapshot.recentBranches.length > 0) {
    const last = snapshot.recentBranches[snapshot.recentBranches.length - 1]!;
    byScope.set(`branch-${last.line}`, {
      id: `branch-${last.line}`,
      scopeLabel: 'Branch (if)',
      expression: last.condition,
      evaluatedExpression: last.condition,
      result: last.taken,
      line: last.line,
      isCurrentStep: last.step === snapshot.step,
      explanation: last.taken
        ? `Condition "${last.condition}" evaluated TRUE.`
        : `Condition "${last.condition}" evaluated FALSE.`,
    });
  }

  return Array.from(byScope.values());
}

/**
 * Generates an accurate plain-English explanation grounded purely in the active trace event.
 */
export function buildStepExplanation(
  snapshot: ExecutionSnapshot,
  pattern: PatternGridState,
): string {
  const evt = snapshot.activeEvent;
  if (!evt) return 'Click Simulate or Visualize to capture and inspect real execution steps.';

  if (snapshot.activeException) {
    return `Exception at line ${snapshot.activeException.source.line}: ${snapshot.activeException.message}`;
  }

  if (evt.event === 'PROGRAM_START') {
    return 'Program execution started inside JVM with JDI step instrumentation.';
  }

  if (evt.event === 'PROGRAM_END') {
    const falseOuter = snapshot.evaluatedConditions.find((c) => !c.result && c.loopId);
    if (falseOuter) {
      return `Execution completed cleanly. Last loop check "${falseOuter.evaluatedExpression ?? falseOuter.expression}" was FALSE.`;
    }
    return 'Execution completed. Output pattern and final variable states are preserved for replay.';
  }

  if (evt.event === 'STDOUT') {
    if (pattern.justNewlined) {
      return `New line executed: moved output cursor to row ${pattern.cursorRow + 1}, column 1 while preserving previous rows.`;
    }
    const text = evt.outputDelta.trim() || evt.outputDelta;
    return `Printed "${text}" at row ${pattern.cursorRow + 1}, column ${pattern.cursorCol} and advanced the output cursor.`;
  }

  if (evt.event === 'STDIN_READ') {
    const lastIn = snapshot.consoleInputs[snapshot.consoleInputs.length - 1];
    if (lastIn) {
      return `Read input value ${JSON.stringify(lastIn.value)} via Scanner.${lastIn.method}().`;
    }
  }

  if (snapshot.activeCondition && !snapshot.activeCondition.result) {
    const cond = snapshot.activeCondition;
    const outVars = Object.values(snapshot.outOfScopeVariables).filter((v) => v.step === evt.step);
    const outText =
      outVars.length > 0
        ? ` Variable ${outVars.map((v) => `${v.name} (last evaluated = ${String(v.value)})`).join(', ')} left scope.`
        : '';
    return `${cond.scopeLabel} condition is false (${cond.evaluatedExpression ?? cond.expression} → FALSE).${outText}`;
  }

  const changedList = evt.changes.filter(
    (c) => !c.variable.startsWith('$') && c.variable !== 'args',
  );
  if (changedList.length > 0) {
    const parts = changedList.map((c) => {
      if (c.removed) return `${c.variable} left scope`;
      if (c.previousValue === undefined)
        return `Initialize ${c.variable} = ${formatShort(c.newValue)}`;
      return `Update ${c.variable}: ${formatShort(c.previousValue)} → ${formatShort(c.newValue)}`;
    });
    const condSuffix = snapshot.activeCondition
      ? ` · ${snapshot.activeCondition.scopeLabel}: ${snapshot.activeCondition.evaluatedExpression ?? snapshot.activeCondition.expression} (${snapshot.activeCondition.result ? 'TRUE' : 'FALSE'})`
      : '';
    return `${parts.join('; ')}.${condSuffix}`;
  }

  if (snapshot.activeCondition) {
    const c = snapshot.activeCondition;
    return `${c.scopeLabel}: ${c.expression} (${c.evaluatedExpression ?? c.expression}) is ${c.result ? 'TRUE' : 'FALSE'}.`;
  }

  if (evt.event === 'METHOD_CALL') {
    const top = evt.callStack[0];
    return top
      ? `Called ${top.methodName}() at line ${evt.source.line}.`
      : `Method call at line ${evt.source.line}.`;
  }

  if (evt.event === 'METHOD_RETURN') {
    return `Returning from method at line ${evt.source.line}.`;
  }

  if (evt.event === 'LOOP_ITERATION') {
    const active = snapshot.activeLoops.filter((l) => l.active);
    const deepest = active[active.length - 1];
    if (deepest) {
      return `Evaluating ${deepest.kind} condition "${deepest.condition}" (iteration ${deepest.iteration}) at line ${evt.source.line}.`;
    }
  }

  return `Stepped to line ${evt.source.line} (${evt.event}).`;
}

function formatShort(v: unknown): string {
  if (v === null) return 'null';
  if (v === undefined) return '—';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
    return String(v);
  }
  if (typeof v === 'object') return Array.isArray(v) ? `[${v.length}]` : 'Object';
  return '—';
}

export function processStepView(
  snapshot: ExecutionSnapshot,
  events: readonly UniversalTraceEvent[],
  stepIndex: number,
): ProcessedStepView {
  const pattern = extractPatternGridState(events, stepIndex, Boolean(snapshot.activeException));
  const variables = buildVariableCards(snapshot);
  const conditions = buildConditionCards(snapshot);
  const explanation = buildStepExplanation(snapshot, pattern);

  const activeLoops = snapshot.activeLoops.filter((l) => l.active);
  const currentIterationText =
    activeLoops.length > 0
      ? activeLoops
          .sort((a, b) => a.depth - b.depth)
          .map(
            (l) =>
              `${l.depth <= 1 ? 'Outer' : l.depth === 2 ? 'Inner' : `L${l.depth}`} #${l.iteration}`,
          )
          .join(' · ')
      : snapshot.activeEvent?.event === 'PROGRAM_END'
        ? 'Completed'
        : '—';

  const currentLine = snapshot.activeSource?.line ?? null;
  const stepSummary = snapshot.activeEvent
    ? `Step ${stepIndex + 1}, Line ${currentLine ?? '—'}: ${explanation}`
    : explanation;

  return {
    snapshot,
    variables,
    conditions,
    pattern,
    explanation,
    currentLine,
    previousLine: snapshot.previousSource?.line ?? null,
    currentIterationText,
    stepSummary,
  };
}
