import { describe, expect, it } from 'vitest';
import { parseTraceEvent, safeParseTraceEvent, TRACE_SCHEMA_VERSION } from './index.js';

describe('UniversalTraceEventSchema', () => {
  it('validates canonical trace event from the specification', () => {
    const sample = {
      schemaVersion: TRACE_SCHEMA_VERSION,
      executionId: 'execution_001',
      step: 12,
      event: 'VARIABLE_UPDATE',
      source: { file: 'Main.java', line: 8 },
      changes: [{ variable: 'sum', previousValue: 10, newValue: 15 }],
      callStack: [],
      outputDelta: '',
    };

    const parsed = parseTraceEvent(sample);
    expect(parsed.executionId).toBe('execution_001');
    expect(parsed.step).toBe(12);
    expect(parsed.changes[0]?.newValue).toBe(15);
  });

  it('rejects fabricated schema versions or negative steps', () => {
    const invalid = safeParseTraceEvent({
      schemaVersion: '2.0',
      executionId: 'execution_001',
      step: -1,
      event: 'VARIABLE_UPDATE',
      source: { file: 'Main.java', line: 8 },
    });

    expect(invalid.success).toBe(false);
  });
});
