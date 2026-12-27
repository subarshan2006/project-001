import { z } from 'zod';

export const TRACE_SCHEMA_VERSION = '1.0' as const;

export const TRACE_EVENT_TYPES = [
  'PROGRAM_START',
  'LINE_STEP',
  'VARIABLE_CREATE',
  'VARIABLE_UPDATE',
  'VARIABLE_REMOVE',
  'ARRAY_ACCESS',
  'ARRAY_UPDATE',
  'OBJECT_ALLOC',
  'OBJECT_FIELD_UPDATE',
  'METHOD_CALL',
  'METHOD_RETURN',
  'BRANCH_DECISION',
  'LOOP_ITERATION',
  'STDIN_READ',
  'STDOUT',
  'STDERR',
  'EXCEPTION',
  'UNSUPPORTED_OPERATION',
  'PROGRAM_END',
] as const;

export type TraceEventType = (typeof TRACE_EVENT_TYPES)[number];

export const SourceLocationSchema = z.object({
  file: z.string().min(1),
  line: z.number().int().nonnegative(),
  column: z.number().int().nonnegative().optional(),
});

export type SourceLocation = z.infer<typeof SourceLocationSchema>;

export const TraceValueSchema: z.ZodType<unknown> = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
  z.object({
    refId: z.string(),
    typeName: z.string(),
    preview: z.string().optional(),
  }),
  z.array(z.unknown()),
  z.record(z.unknown()),
]);

export const VariableChangeSchema = z.object({
  variable: z.string().min(1),
  typeName: z.string().optional(),
  previousValue: TraceValueSchema.optional(),
  newValue: TraceValueSchema.optional(),
  removed: z.boolean().optional(),
  scope: z.enum(['local', 'parameter', 'field', 'static']).optional(),
});

export type VariableChange = z.infer<typeof VariableChangeSchema>;

export const StackFrameSchema = z.object({
  frameId: z.string().min(1),
  methodName: z.string().min(1),
  className: z.string().min(1),
  source: SourceLocationSchema,
  locals: z.record(TraceValueSchema).default({}),
});

export type StackFrame = z.infer<typeof StackFrameSchema>;

export const UniversalTraceEventSchema = z.object({
  schemaVersion: z.literal(TRACE_SCHEMA_VERSION),
  executionId: z.string().min(1),
  attemptId: z.string().optional(),
  step: z.number().int().nonnegative(),
  event: z.enum(TRACE_EVENT_TYPES),
  timing: z.enum(['before', 'after', 'snapshot']).optional(),
  source: SourceLocationSchema,
  changes: z.array(VariableChangeSchema).default([]),
  callStack: z.array(StackFrameSchema).default([]),
  outputDelta: z.string().default(''),
  timestampMs: z.number().nonnegative().optional(),
  unsupportedReason: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export type UniversalTraceEvent = z.infer<typeof UniversalTraceEventSchema>;

export const ExecutionTraceDocumentSchema = z.object({
  schemaVersion: z.literal(TRACE_SCHEMA_VERSION),
  executionId: z.string().min(1),
  attemptId: z.string().optional(),
  language: z.string().min(1),
  sourceHash: z.string().min(1),
  inputHash: z.string().optional(),
  runtimeVersion: z.string().optional(),
  traceCoverage: z
    .enum(['off', 'recording', 'complete', 'truncated', 'unsupported', 'failed'])
    .optional(),
  lastContiguousSeq: z.number().int().nonnegative().optional(),
  truncated: z.boolean().default(false),
  truncationReason: z.string().optional(),
  events: z.array(UniversalTraceEventSchema),
});

export type ExecutionTraceDocument = z.infer<typeof ExecutionTraceDocumentSchema>;

export function parseTraceEvent(input: unknown): UniversalTraceEvent {
  return UniversalTraceEventSchema.parse(input);
}

export function safeParseTraceEvent(input: unknown) {
  return UniversalTraceEventSchema.safeParse(input);
}
