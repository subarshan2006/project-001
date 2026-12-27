# CodeLens edge case specification

For the coding agent and reviewer • Java-first release • 16-sprint roadmap

This document proposes behavior and acceptance tests. All tests begin pending. No passing results or deployed controls are implied.

## How to use this specification

Start each feature with its failure cases. Use the case ID in the test name and record the tested commit, input, actual result and evidence. The sprint numbers refer to the existing roadmap. An earlier pilot that exposes a feature needs its safety checks before students get access. Defer a feature explicitly when its checks fail.

**Scope.** Start with single-threaded Java programs, batch input and replay of recorded events. The Node.js API owns authorization, job state and delivery. BullMQ schedules work. A separate execution environment compiles and runs Java. A Java Debug Interface (JDI) tracer collects snapshots. Add targeted instrumentation for operations that need finer detail. React reconstructs state before animating it. Interactive input, partial preview and advanced views each need their own capability check.

**Four actions**

- Run compiles the student's exact source or a documented exercise harness and returns the program result.
- Visualize records a bounded trace on a public example or the student's input. Expose the exact source and input used for that run to its owner.
- Preview creates a temporary, clearly labeled variant for a supported incomplete snippet. Show the inserted text and any assumptions. Never award credit for a preview.
- Submit evaluates the original solution with a pinned problem version and judge policy. Keep hidden inputs, outputs, execution traces and internal diagnostics private.

## State model

Store a logical run ID, unique worker attempt ID, owner, mode, immutable source/input versions, harness version, runtime version and limit policy. Identify each event by run, attempt and sequence number. Add the supported source range, frame, event type, timing (before, after or snapshot), and only observed values. An absent value, a Java null and an omitted subtree have different meanings.

| Independent field | Allowed examples                                                                                                                | Decision                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Job phase         | queued, compiling, running, waiting for input, finished                                                                         | A request to cancel can race with completion. Commit one terminal outcome atomically.              |
| Program outcome   | succeeded, compile error, runtime error, time limit, memory limit, output limit, input timeout, cancelled, infrastructure error | Use measured evidence. An unexplained worker exit is an infrastructure error until diagnosed.      |
| Trace coverage    | off, recording, complete, truncated, unsupported, failed                                                                        | Save the final contiguous event number and cause. A successful program may have a truncated trace. |
| Playback          | paused, playing, buffering, ended                                                                                               | Local playback only. Changing playback speed never changes execution quotas.                       |
| Judge verdict     | pending, accepted, wrong answer, limit exceeded, compile error, runtime error, needs rejudge                                    | Award a verdict only for a valid judged submission.                                                |

**Acceptance method.** For small deterministic fixtures, compare ordinary and traced executions using the same Java runtime, harness and inputs. Compare return values, final mutations, stdout and exception behavior. Check intermediate states separately against hand-reviewed expectations. At each step, compare replay from the beginning with replay from the nearest checkpoint. Keep synthetic replay fixtures in tests only.

## Test matrix

Each requirement has a triggering case and a result to verify. Critical and High reproduce the original category priorities. Treat any observed data leak, unsafe execution or misleading trace as a release blocker for the affected feature.

### 1. Compilation and incomplete code

**Critical.** Sprints 3, 4, 12.

Compile the exact draft first in normal modes. Keep a source map for any generated wrapper or preview edit.

| Case     | Trigger                                                    | Expected behavior and test assertion                                                                                                         |
| -------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-01-01 | Blank document or comments only                            | Tell the student to enter executable code. Create no execution or playback session.                                                          |
| EC-01-02 | Compile a valid program, then remove a semicolon and rerun | Show the current diagnostic with line and column. No new frames or stale bytecode execute. Preserve the earlier run in history.              |
| EC-01-03 | A snippet lacks a final closing brace                      | Run reports the error. Preview may insert a brace in a copy only if a parser validates the recovery and the copy compiles. Show the edit.    |
| EC-01-04 | The draft ends with `int total =`                          | Identify the unfinished expression. Never insert zero. Offer an independently compilable earlier block only when its dependencies are known. |
| EC-01-05 | A string or comment contains a brace                       | Use a Java parser to distinguish text from delimiters. Preserve the original literal and leave valid source intact.                          |
| EC-01-06 | An exercise wrapper or method signature fails              | Map student errors to editor lines. Mark broken platform wrappers as configuration errors and preserve the attempt for retry.                |

### 2. Input handling

**Critical.** Sprints 3, 4, 7, 13.

Choose batch or interactive input explicitly. Use the exercise schema only for structured inputs. A free-form program can consume input in arbitrary ways.

| Case     | Trigger                                                                             | Expected behavior and test assertion                                                                                                                              |
| -------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-02-01 | A batch program calls nextInt five times after reading 5, but only 10 and 20 follow | Close stdin after the bytes supplied. The third required element read reaches EOF. Show the actual exception if uncaught and retain the first two assignments.    |
| EC-02-02 | The same input arrives interactively                                                | When a supported read actually blocks, show Waiting for input. Resume the same attempt when more input arrives. Provide Finish input, cancel and an idle timeout. |
| EC-02-03 | The student enters abc or an out-of-range integer for nextInt                       | Preserve the token and Scanner behavior. Display an uncaught InputMismatchException. Allow the student's catch block to recover.                                  |
| EC-02-04 | A nextLine follows nextInt with a trailing newline                                  | Preserve the line ending and the empty remainder. Do not auto-skip it or strip leading spaces.                                                                    |
| EC-02-05 | The exercise accepts an empty array, a zero, an empty string or Tamil text          | Distinguish empty from missing. Preserve text, whitespace and encoding. Enforce declared sizes before allocating structured inputs.                               |
| EC-02-06 | A reconnect resends interactive input                                               | Use a per-run input sequence, owner check and acknowledgement. Deliver each accepted chunk once to the live attempt. Keep a hard session lifetime.                |

### 3. Runtime errors and infinite loops

**Critical.** Sprints 4, 5, 6, 16.

Enforce separate compile, CPU, wall-clock, memory, output and trace limits. Record the actual reason each job stopped.

| Case     | Trigger                                             | Expected behavior and test assertion                                                                                                                                               |
| -------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-03-01 | An unhandled array read goes past the final element | Highlight the failing access and show its index and length if observed. Keep the prior state. No successful read or write is shown.                                                |
| EC-03-02 | An exception is caught in student code              | Show the throw and transfer to the catch block if observed. Allow normal completion. Only an unhandled exception ends the run as a runtime error.                                  |
| EC-03-03 | A loop consumes CPU without producing output        | An external supervisor terminates the entire job at the configured limit, releases the slot and reports a time limit. Avoid claiming a proven infinite loop.                       |
| EC-03-04 | A large allocation or deep recursion fails          | Distinguish reported JVM errors, confirmed supervisor resource limits and unknown worker loss. Bound stack inspection and show any truncation.                                     |
| EC-03-05 | The program prints continuously                     | Bound stdout and stderr outside the student process. Apply the documented output policy, retain a capped prefix and report the reason. Never render unbounded text.                |
| EC-03-06 | A finite loop exceeds the detailed event budget     | Stop recording at a known sequence, mark trace truncated and continue under execution limits if supported. Show any later program result separately from the final recorded frame. |

### 4. Execution trace accuracy

**Critical.** Sprints 5, 6, 11.

Capture visible values while the thread is suspended. A JDI step stop indicates the instruction about to execute. Use targeted probes when precise expression events matter.

| Case     | Trigger                                                             | Expected behavior and test assertion                                                                                                                                        |
| -------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-04-01 | A line changes sum from 10 to 15                                    | A before-line frame shows 10. Only an observed post-write frame shows 15. If the precise event is unavailable, show the next observed snapshot without inventing its cause. |
| EC-04-02 | Several statements share a line, or x is assigned its current value | In snapshot mode show only observed states. In instrumented mode verify the order and count of writes, including equal-value writes.                                        |
| EC-04-03 | Short circuit with int i=0 and false && ++i>0                       | The right operand never runs. Assert i remains 0. An array access using i++ must increment exactly once.                                                                    |
| EC-04-04 | Recursive calls reuse the name n                                    | Store a distinct call frame ID and scope for each n. On return, restore the caller's own value. Never retain a live JDI frame after resume.                                 |
| EC-04-05 | A local lacks debugging information or a library call is opaque     | Show unavailable or a bounded before/after view. Do not substitute zero, null, fabricated comparisons or guessed source locations.                                          |
| EC-04-06 | A program uses threads, time or random data                         | State the supported tracing scope. Offer ordinary Run for unsupported tracing. Keep a recorded run stable on replay without promising an identical fresh run.               |

### 5. Automatic data structure recognition

**Critical.** Sprints 6, 8, 9, 10.

Separate observed Java types from the meaning a student chooses. Apply a compatible manual view, then compatible exercise metadata, then known adapters, then a generic view.

| Case     | Trigger                                                   | Expected behavior and test assertion                                                                                             |
| -------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| EC-05-01 | A new int[5][5] could be a board, table or graph          | Start with its actual matrix values. A graph view needs defined edge rules. Never invent edges from zero-filled cells.           |
| EC-05-02 | An int[][] has rows of different lengths and a null row   | Render actual row lengths, including empty and null rows. Do not create missing cells.                                           |
| EC-05-03 | An array is named graph but holds arbitrary scores        | Names alone do not trigger a graph adapter. Preserve indexed values and let the student change the view.                         |
| EC-05-04 | A custom class uses data and link instead of val and next | Allow an explicit field mapping. Validate field types before connecting objects. Otherwise show fields and references.           |
| EC-05-05 | A user selects a tree view for a cyclic graph             | Detect a repeated node along the active path. Explain the incompatible view and display the reference graph without losing data. |
| EC-05-06 | The input changes after manual mapping                    | Revalidate per run and object shape. If a mapping no longer fits, explain the fallback and clear obsolete markers.               |

### 6. Animation and visualization accuracy

**Critical.** Sprints 6, 7, 8, 11.

Apply a recorded event to the state first. Let the animation interpolate between states. All panels share a single playback cursor.

| Case     | Trigger                                                          | Expected behavior and test assertion                                                                                                           |
| -------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-06-01 | Faulty swap starts at [5,9] and writes a[0]=a[1], then a[1]=a[0] | Show [5,9] → [9,9] → [9,9] if both writes are captured. In snapshot mode do not invent the second write. Never animate [9,5] as actual output. |
| EC-06-02 | A valid swap uses a temporary variable                           | Show the saved value and intermediate duplicate before the second write. A compact swap animation must retain an expandable detailed path.     |
| EC-06-03 | A loop prints a triangle with blanks, tabs or missing newlines   | Build rows from captured characters, preserving whitespace. Only show expected positions as a separately labeled comparison layer.             |
| EC-06-04 | A pointer reaches -1 or array.length                             | Display the boundary marker outside the cells. Show an exception only if the program actually accesses the invalid index.                      |
| EC-06-05 | A string contains Tamil text or emoji                            | Preserve the Java UTF-16 index mapping. If grouping characters for readability, expose the original code-unit range and exact selected index.  |
| EC-06-06 | The student pauses or seeks during an animation                  | Cancel in-flight transitions and redraw all panels from the selected state. With reduced motion, show identical values and text immediately.   |

### 7. Memory and object references

**High.** Sprints 5, 6, 9.

Use an object table per attempt. Bind variables by frame and scope to tracked object identities. Copy bounded values into the trace so past frames cannot change.

| Case     | Trigger                                                           | Expected behavior and test assertion                                                                                                              |
| -------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-07-01 | b=a followed by b[1]=99                                           | Draw one array with two references. Both names show the update. The previous frame retains its earlier value.                                     |
| EC-07-02 | b=a.clone() on an int[] followed by a write                       | Draw separate arrays and verify the original is unchanged. For a shallow copy of object elements, keep shared nested references.                  |
| EC-07-03 | Two nodes have the same value and are distinct objects            | Use two identities. Compare values only for display and never merge distinct nodes based on equality.                                             |
| EC-07-04 | A reference changes to null or leaves scope                       | Remove the binding or draw null. A still-referenced object stays visible. Do not claim garbage collection based on loss of one binding.           |
| EC-07-05 | A reference points to itself or forms a long cycle                | Detect seen identities, draw a back edge and stop recursive expansion. Limit total inspected nodes as well as depth.                              |
| EC-07-06 | An object is unavailable or a graph exceeds the inspection budget | Preserve prior snapshots and mark unavailable or omitted children distinctly. Never join unrelated objects across attempts or reused identifiers. |

### 8. Advanced DSA and custom structures

**High.** Sprints 9, 10, 11.

Implement each adapter against concrete observable fields and operations. Allow several coordinated panels. Keep the raw state accessible.

| Case     | Trigger                                                                   | Expected behavior and test assertion                                                                                                                  |
| -------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-08-01 | Reverse 1 → 2 → 3 using prev, curr and next                               | After the first link write, node 1 points to null and the saved reference still reaches node 2. Show disconnected fragments during reversal.          |
| EC-08-02 | A recursive tree has duplicate values, missing children or a shared child | Keep distinct identities and null gaps. A shared child gets one identity with two links. Switch to a graph layout if needed.                          |
| EC-08-03 | BFS starts in a disconnected graph with a self-loop                       | Render only observed visits. Leave unreachable nodes unvisited. If the student's algorithm repeats a visit, preserve it.                              |
| EC-08-04 | The algorithm represents weighted edges including weight zero             | Use an explicit no-edge sentinel and directedness from the exercise. Preserve zero weights and parallel edges where the representation supports them. |
| EC-08-05 | A monotonic stack processes [2,2,1]                                       | Track indices separately from equal values. Verify that changing > to >= changes the recorded pop sequence on the equal pair.                         |
| EC-08-06 | A DP table contains zero or backtracking undoes a move                    | Distinguish an observed write of zero from an unobserved cell. Show dependencies only for known reads. Restore a board cell only on actual undo.      |

### 9. Playback, rewind and edits

**High.** Sprints 3, 5, 6, 12.

Replay immutable history. Source, input, runtime or harness changes start a new run. The old recording keeps its own source and inputs.

| Case     | Trigger                                                           | Expected behavior and test assertion                                                                                                                                       |
| -------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-09-01 | Source changes from i<5 to i<10 during playback                   | Mark the old run outdated and stop highlighting the edited buffer. Offer the original source with replay, or start a new run.                                              |
| EC-09-02 | Only the input changes                                            | Mark the current trace stale for the new input. Leave the recorded input available under the old run.                                                                      |
| EC-09-03 | Step backward over a printed character, a return or a mutation    | Rebuild output, stack, heap and variables from a preceding checkpoint plus deltas. Compare with forward replay and verify no input request or external action is repeated. |
| EC-09-04 | A stream duplicates event 40 and delivers 42 before 41            | Deduplicate by attempt and sequence. Buffer gaps within limits, request missing events or a checkpoint and never display a discontinuous history as complete.              |
| EC-09-05 | A user presses Cancel while a job finishes                        | Use a single atomic terminal transition. Show the winning state and stop later updates from overriding it. Repeated cancellation returns the same terminal status.         |
| EC-09-06 | An older result arrives after a new run starts or a trace expires | Do not update the active run with another attempt. Return an explicit expired message on missing history and offer a fresh execution.                                      |

### 10. Security and malicious submissions

**Critical.** Sprints 1, 2, 4, 5, 13, 16.

Treat compilation, runtime, debugger data and student output as untrusted. Verify isolation before any shared student pilot. Security review continues throughout the roadmap.

| Case     | Trigger                                                                          | Expected behavior and test assertion                                                                                                                                                         |
| -------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-10-01 | The sandbox is unavailable at dispatch                                           | Fail closed and return a service error. Never fall back to a host shell or the application process. Verify no student code starts.                                                           |
| EC-10-02 | A compilation job starts                                                         | Use a fixed compiler and argument list, disable unnecessary annotation processing, restrict dependencies and bound compile resources. Do not accept client-supplied compiler flags or paths. |
| EC-10-03 | A worker handles a new submission after another user                             | Use a fresh unprivileged environment with a read-only base, private bounded workspace, no host mounts, container control socket, service credentials or shared user files. Verify cleanup.   |
| EC-10-04 | A student job requires no network                                                | Deny outbound access and host services. Keep debugger transport private to a single job and trusted tracer. Confirm the sandbox policy through controlled infrastructure checks.             |
| EC-10-05 | A different account requests a run, trace, input channel, stream or cancellation | Check ownership and allowed action on every endpoint, subscription and reconnect. Refuse access with no data or side effects. Protect class and contest boundaries.                          |
| EC-10-06 | Output contains markup, control sequences or an oversized trace                  | Render as escaped text, sanitize terminal controls, validate event schema and size and limit retained data. Keep raw code and inputs out of routine logs.                                    |

### 11. Concurrency and scalability

**High.** Sprints 4, 5, 6, 15, 16.

Treat queue retries as possible. Persist one logical job, separate attempts, and one final result. Use capacity limits and fair scheduling.

| Case     | Trigger                                                                    | Expected behavior and test assertion                                                                                                                                   |
| -------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-11-01 | A double click or client retry repeats a launch                            | Use a user-scoped idempotency key bound to the request. Same key and body returns the existing job. A different body with that key is rejected.                        |
| EC-11-02 | An execution worker dies after storing a result but before acknowledgement | Return the existing terminal result on retry. Enforce unique score records. Do not issue a second award.                                                               |
| EC-11-03 | A worker crashes halfway through recording                                 | Mark that attempt interrupted. A bounded retry starts a fresh attempt with separate events. Do not combine traces or silently replay an interactive session.           |
| EC-11-04 | The service receives more jobs than available slots                        | Run only up to measured capacity. Queue fairly by user and job class. At a configured backlog limit return a retryable busy response. Record queue wait independently. |
| EC-11-05 | Redis or the database becomes unavailable                                  | Do not acknowledge a job that was never durably accepted. Reconcile accepted jobs after recovery. Verify the student can retrieve status without duplicate execution.  |
| EC-11-06 | A slow browser receives a very large trace                                 | Apply bounded buffers, chunked reads and backpressure. Reconnect at the last acknowledged event. Check memory use and cross-user isolation under mixed load.           |

### 12. Online judging and contest fairness

**High.** Sprints 13, 14, 15, 16.

Pin rules at submission time. Judge using clean runs separate from visualization. Keep the trusted comparator, expected answers and scoring outside student-controlled execution.

| Case     | Trigger                                                                     | Expected behavior and test assertion                                                                                                                                   |
| -------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EC-12-01 | A submission runs against hidden tests                                      | Return the allowed verdict only. Do not expose hidden input, stdout, stderr, diagnostics, traces or derived AI explanations through any student-facing endpoint.       |
| EC-12-02 | A task accepts several valid answers or decimal tolerances                  | Choose exact, whitespace-aware, numeric or custom checking per problem. Test valid alternatives and invalid near misses. Pattern exercises preserve meaningful spaces. |
| EC-12-03 | A submission arrives just before the deadline and waits in queue            | Use trusted server receipt time and a published boundary, such as start inclusive and end exclusive. Test just before, exactly at and after the deadline.              |
| EC-12-04 | A judge worker fails or uses a broken reference fixture                     | Record a system error and rejudge the accepted attempt under the same policy. Do not penalize the student for infrastructure failure.                                  |
| EC-12-05 | A solution passes in Run but Visualize exceeds its trace budget             | Use untraced evaluation with consistent runtime and resource rules for ranked submissions. Debugger overhead and trace truncation never decide a contest verdict.      |
| EC-12-06 | A ranked participant requests restricted help or receives a similarity flag | Enforce published assistance rules on the server. Treat similarity as review evidence, preserve the original submission and allow appeal before a penalty.             |

## First integration test

Use this Java program in Run and Visualize with batch input `2 5 9`. Compile inside the isolated worker. The example deliberately loses the original first element.

```java
import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner input = new Scanner(System.in);
        int n = input.nextInt();
        int[] a = new int[n];
        for (int i = 0; i < n; i++) {
            a[i] = input.nextInt();
        }
        int[] b = a;
        b[0] = a[1];
        a[1] = b[0];
        System.out.println(a[0] + " " + a[1]);
    }
}
```

| Test input or change                                                    | What the test should prove                                                                                                                                                           |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2 5 9                                                                   | Output is 9 9 plus newline. Both names point to the same array. An ordinary swap exercise would mark this result wrong.                                                              |
| 2 5                                                                     | With closed stdin, the second element read throws NoSuchElementException. The first value is 5 and the second cell still has Java's default 0. Do not mark the second value as read. |
| 1 5                                                                     | Reading a[1] throws ArrayIndexOutOfBoundsException. The first write through b does not complete.                                                                                     |
| 2 5 xyz                                                                 | An unhandled InputMismatchException occurs when reading the second element.                                                                                                          |
| Replace the two assignment lines with a correct temporary-variable swap | With 2 5 9 the new output is 9 5. The original run still replays 9 9.                                                                                                                |
| Remove the final brace                                                  | Run reports a compilation error. A supported Preview lists the added brace, uses a separate copy and cannot be submitted as the original.                                            |

## Implementation and release order

1. In Sprints 1–4, define immutable run metadata and isolate both compiler and runtime. Cover diagnostics, batch input, ownership, resource limits, retries and cancellation.
2. In Sprints 5–8, compare traced and ordinary Java runs. Prove correct source timing, alias tracking, replay and meaningful fallback behavior. Hold an internal pilot only after testing safety controls.
3. In Sprints 9–12, add each structure adapter behind tests. Expand instrumentation incrementally, then enable labeled preview. Unsupported cases must continue to have an honest generic view or an explicit reason.
4. In Sprints 13–16, add comparison policies, hidden-test isolation, assistance controls, rejudging, fairness checks, load measurements and recovery exercises.

**Test responsibilities.** Use JUnit for Java fixtures and tracing, Vitest for replay and visual state, Supertest for ownership and API transitions, and Playwright for browser interactions. Verify worker limits and cleanup in a dedicated isolated test environment. Simulate queue interruptions in integration tests. Use a trusted baseline and small bounded fixtures. Never run arbitrary submissions on the application host.

**Completion report.** For each case, record pending, passed, failed, blocked or deferred. Include the ID, runtime and commit, fixture, expected and actual outcome, test name, evidence and any limitation. Distinguish unavailable coverage from verified behavior. Report queue wait, execution duration, trace generation time, stored bytes and browser playback cost separately when choosing limits.

## Engineering references

- [Oracle, javac compiler settings](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html)
- [Oracle, Scanner input and exceptions](https://docs.oracle.com/en/java/javase/26/docs/api/java.base/java/util/Scanner.html)
- [Oracle, StepEvent and execution timing](https://docs.oracle.com/en/java/javase/27/docs/api/jdk.jdi/com/sun/jdi/event/StepEvent.html)
- [Oracle, StackFrame lifetime](https://docs.oracle.com/javase/9/docs/api/com/sun/jdi/StackFrame.html)
- [Docker, resource constraints](https://docs.docker.com/engine/containers/resource_constraints)
- [gVisor, security model and sandbox boundaries](https://gvisor.dev/docs/architecture_guide/security/)
- [OWASP, authorization patterns](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Patterns_Cheat_Sheet.html)
- [BullMQ, idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs)
