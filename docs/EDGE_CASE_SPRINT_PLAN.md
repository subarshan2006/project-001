# CodeLens Phase 7 Sprint Plan — Edge Case & Adversarial Hardening (Sprints 17–20)

Derived from [CodeLens_Edge_Case_Specification.md](file:///Users/subarshan/Desktop/Project-001/CodeLens_Edge_Case_Specification.md) (Java-first release).

Each sprint follows failure-first engineering: start with failing tests tagged by exact case ID (`EC-XX-XX`), record runtime/commit/input/expected/actual evidence, and verify no regression in Sprints 1–16 before marking a case `passed`.

---

## Roadmap Overview

| Sprint | Title                                                              | Edge Case Categories                                                    | Primary Workspaces                                                                                | Target Priority |
| :----: | :----------------------------------------------------------------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------ | :-------------- |
| **17** | Immutable Attempt State, Trace Timing & First Integration Fixture  | State Model, First Integration Test, `EC-04`, `EC-07-01/04/05`, `EC-09` | `packages/trace-schema`, `packages/shared-types`, `apps/execution-worker`, `services/java-tracer` | P0 / Critical   |
| **18** | Compilation Guards, Interactive Stdin & Bounded Resource Controls  | `EC-01`, `EC-02`, `EC-03`                                               | `services/java-tracer`, `apps/api`, `apps/execution-worker`, `apps/web`                           | P0 / Critical   |
| **19** | Visualization Invariants, UTF-16 Indexing & Custom Adapters        | `EC-05`, `EC-06`, `EC-07-02/03/06`, `EC-08`                             | `packages/visualization-core`, `apps/web`, `services/java-tracer`                                 | Critical / High |
| **20** | Idempotency, Contest Fairness, Security Hardening & Playwright E2E | `EC-10`, `EC-11`, `EC-12`, Completion Report                            | `apps/api`, `apps/execution-worker`, `services/java-tracer`, `tests/`                             | Critical / High |

---

## Sprint 17 — Immutable Attempt State, Trace Timing & First Integration Fixture

**Goal:** Enforce the independent 5-field execution state model, atomic terminal cancellation vs completion transitions, exact trace step timing (`before`/`after`/`snapshot`), and automate the reference First Integration Test suite.

### Deliverables

1. **Independent Execution State Model (`packages/shared-types`, `apps/api/models/Execution.ts`, `apps/execution-worker`):**
   - Separate `jobPhase` (`queued | compiling | running | waiting_for_input | finished`), `programOutcome` (`succeeded | compile_error | runtime_error | time_limit | memory_limit | output_limit | input_timeout | cancelled | infrastructure_error`), `traceCoverage` (`off | recording | complete | truncated | unsupported | failed`), `playback` metadata, and judge `verdict`.
   - Store immutable `attemptId`, `inputHash`, `harnessVersion`, `runtimeVersion`, and `lastContiguousSeq`.
   - Implement atomic terminal state transitions (`findOneAndUpdate` guarding `jobPhase !== 'finished'`) to eliminate Cancel vs Completion races (`EC-09-05`), and stale input + source mismatch banners (`EC-09-01`, `EC-09-02`, `EC-09-06`).
2. **Trace Accuracy & JDI Timing (`services/java-tracer`, `packages/trace-schema`):**
   - Add `timing: 'before' | 'after' | 'snapshot'` on trace events (`EC-04-01`), equal-value/multi-statement write counting (`EC-04-02`), short-circuit assertion checks (`false && ++i > 0`, `EC-04-03`), recursive frame ID isolation (`EC-04-04`), explicit `unavailable` sentinels (`EC-04-05`), and documented multi-thread/random/time fallback (`EC-04-06`).
   - Rewind equivalence property test: compare replay from step 0 against replay from nearest checkpoint on every step (`EC-09-03`), plus sequence deduplication & gap buffering (`EC-09-04`).
3. **First Integration Test Suite (`JdiTraceExecutorTest.java` + `executions.test.ts`):**
   - Automate the 6 fixture variants on the aliased array swap bug (`2 5 9` -> `9 9`, `2 5` -> `NoSuchElementException` retaining `a[0]=5` and default `a[1]=0`, `1 5` -> `ArrayIndexOutOfBoundsException`, `2 5 xyz` -> `InputMismatchException`, fixed temp-var swap preserving `9 9` history, and missing-brace `Preview`).

**Cases Covered:** `EC-04-01..06`, `EC-07-01/04/05`, `EC-09-01..06`, State Model, First Integration Test.

---

## Sprint 18 — Compilation Guards, Interactive Stdin & Bounded Resource Controls

**Goal:** Harden blank/partial snippet rules, preserve exact stdin/newline/UTF-8 semantics, add optional live interactive input sessions, and classify output/memory/trace budget terminations accurately.

### Deliverables

1. **Compilation & Recovery Safeguards (`services/java-tracer`, `apps/web`):**
   - Reject blank or comment-only submissions before job creation with constructive prompt (`EC-01-01`).
   - Preserve run history and prevent stale bytecode replay after edit + compile error (`EC-01-02`).
   - Line/column source-map translation for `function_signature` & `Preview` edits plus platform wrapper `configuration_error` classification (`EC-01-06`).
   - Strengthen `EC-01-03..05` assertions across nested strings/comments and non-zero unfinished-expression rejection.
2. **Batch & Interactive Input Handling (`services/java-tracer`, `apps/api`, `apps/web`):**
   - Close batch stdin EOF accurately preserving partial reads & uncaught/caught `InputMismatchException` and `nextLine()` newline remainder (`EC-02-01`, `EC-02-03`, `EC-02-04`).
   - Distinguish empty strings/arrays/zero from missing values with full UTF-8 Tamil input support (`EC-02-05`).
   - Build optional capability-gated interactive stdin streaming (`EC-02-02`, `EC-02-06`): `Waiting for input` phase, Redis stream chunk dedup by `(attemptId, inputSeq)` with owner verification, Finish input button, and idle timeout (`input_timeout`).
3. **Runtime Errors & Resource Caps (`services/java-tracer`, `apps/execution-worker`):**
   - Capture failing array index + length on `ArrayIndexOutOfBoundsException` without showing phantom write (`EC-03-01`); trace throw -> catch transfer for caught exceptions (`EC-03-02`).
   - Distinct supervisor `output_limit` outcome with capped stdout/stderr prefix (`EC-03-05`), `time_limit` termination (`EC-03-03`), bounded deep-recursion stack inspection (`EC-03-04`), and trace-budget `truncated` marker preserving later program output (`EC-03-06`).

**Cases Covered:** `EC-01-01..06`, `EC-02-01..06`, `EC-03-01..06`.

---

## Sprint 19 — Visualization Invariants, UTF-16 Indexing & Custom Adapters

**Goal:** Eliminate false structural inference, support manual class/graph mappings, handle Tamil/emoji UTF-16 indexing, and verify custom DSA adapter accuracy.

### Deliverables

1. **Data Structure Inference & Manual Mapping (`packages/visualization-core`, `apps/web`):**
   - Enforce priority: manual view -> compatible metadata -> verified adapter -> generic fallback (`EC-05-01`, `EC-05-03`).
   - Render jagged `int[][]` arrays and `null` rows faithfully (`EC-05-02`).
   - Add custom field-mapping dialog (`data`/`link` -> linked node), cyclic-tree incompatibility banner switching cleanly to reference graph (`EC-05-05`), and automatic revalidation on new runs (`EC-05-06`).
2. **Animation & Reference Accuracy (`packages/visualization-core`, `apps/web`):**
   - Faulty swap (`[5,9] -> [9,9] -> [9,9]`) vs valid temp-var swap path (`EC-06-01`, `EC-06-02`); exact whitespace preservation in pattern output with separate expected overlay (`EC-06-03`); out-of-bounds `-1`/`length` pointer badges (`EC-06-04`); UTF-16 code-unit + grapheme indexing for Tamil/emoji (`EC-06-05`); instant state sync on pause/seek & reduced-motion (`EC-06-06`).
   - `a.clone()` deep vs shallow copy distinction (`EC-07-02`), distinct same-value node identities (`EC-07-03`), and object-budget omitted-child markers (`EC-07-06`).
   - Disconnected list reversal fragments (`EC-08-01`), shared/duplicate tree children (`EC-08-02`), BFS disconnected/self-loop visits (`EC-08-03`), zero-weight edge sentinel (`EC-08-04`), `[2,2,1]` monotonic stack `>` vs `>=` index separation (`EC-08-05`), and DP zero-write vs unwritten distinction (`EC-08-06`).

**Cases Covered:** `EC-05-01..06`, `EC-06-01..06`, `EC-07-02/03/06`, `EC-08-01..06`.

---

## Sprint 20 — Idempotency, Contest Fairness, Security Hardening & Playwright E2E

**Goal:** Guarantee distributed retry idempotency, contest rejudging & custom comparators, production container security verification, browser E2E testing, and produce the signed Case-by-Case Completion Report.

### Deliverables

1. **Concurrency & Idempotency (`apps/api`, `apps/execution-worker`):**
   - Require/support user-scoped `Idempotency-Key` on job/submission creation (`409` on key reuse with altered body, `EC-11-01`).
   - Unique `(contestId, userId, problemSlug)` rating/score locks (`EC-11-02`), interrupted-attempt isolation without merging partial traces (`EC-11-03`), user/class queue fairness & backpressure busy responses (`EC-11-04`, `EC-11-06`), and Redis/DB outage reconciliation tests (`EC-11-05`).
2. **Security Isolation & Output Sanitization (`services/java-tracer`, `apps/api`, `apps/web`):**
   - Pass `-proc:none` to `javac`, lock compiler flags server-side (`EC-10-02`), test fail-closed sandbox dispatch (`EC-10-01`), cross-user ownership denial across HTTP + SSE + Socket.IO (`EC-10-05`), ANSI control-sequence stripping / escaped text rendering, and log redaction of student source/stdin (`EC-10-06`).
3. **Judging Comparators, Rejudging & Playwright E2E (`apps/api`, `tests/e2e`):**
   - Per-problem comparator policies (`exact`, `token_whitespace`, `numeric_tolerance`, `pattern_strict_spaces`, `EC-12-02`), receipt-time boundary fairness (`EC-12-03`), infrastructure `needs_rejudge` flow (`EC-12-04`), and untraced contest judging (`EC-12-05`).
   - Add Playwright browser E2E suite testing full Run/Visualize/Preview/Submit UI flows, seek/pause cancellation, and Tamil/English AI Mentor (`tests/e2e/`).
   - Populate the **Edge Case Completion Report** recording status (`pending | passed | failed | blocked | deferred`), commit SHA, fixture, and latency/storage breakdown across all 72 `EC-XX-XX` checks.
