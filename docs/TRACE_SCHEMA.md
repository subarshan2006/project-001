# Universal Execution Trace Schema

Canonical schema defined in `packages/trace-schema` (`schemaVersion: "1.0"`).

## Event Structure

```json
{
  "schemaVersion": "1.0",
  "executionId": "execution_001",
  "step": 12,
  "event": "VARIABLE_UPDATE",
  "source": { "file": "Main.java", "line": 8 },
  "changes": [{ "variable": "sum", "previousValue": 10, "newValue": 15 }],
  "callStack": [],
  "outputDelta": ""
}
```

## Supported Event Types (v1.0)

- `PROGRAM_START`
- `LINE_STEP`
- `VARIABLE_CREATE`
- `VARIABLE_UPDATE`
- `VARIABLE_REMOVE`
- `ARRAY_ACCESS`
- `ARRAY_UPDATE`
- `OBJECT_ALLOC`
- `OBJECT_FIELD_UPDATE`
- `METHOD_CALL`
- `METHOD_RETURN`
- `STDOUT`
- `STDERR`
- `EXCEPTION`
- `UNSUPPORTED_OPERATION`
- `PROGRAM_END`
