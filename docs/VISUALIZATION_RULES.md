# Visualization Rules

1. **Zero Fabricated State:** Every rendered frame must derive strictly from recorded trace events conforming to `packages/trace-schema`.
2. **Explicit Uncertainty & Fallback:** If a data structure or operation cannot be reliably recognized from types, references, and metadata, fall back to a generic variable/object-graph view and emit explicit markers for unsupported operations.
3. **Decoupled Playback:** `packages/visualization-core` must remain independent of Java and depend only on normalized trace events.
4. **Honest Bug Rendering:** Incorrect student programs must visualize their actual erroneous state, loop counts, exceptions, and output.
