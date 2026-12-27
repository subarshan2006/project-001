# Changelog

## [1.0.0] — Sprints 13–16: Judge, AI Mentor, Contests & Production Launch

- **Sprint 16:** Added `ExecutionModel` TTL expiration (`expiresAt`) & compound indexes, `apiLimiter`, `GET /api/admin/queues` BullMQ monitor, `FeedbackModel` + modal in `AppShell`, `docker-compose.prod.yml`, `backup.sh`/`restore.sh`, `docs/SCALING_AND_DEPLOYMENT.md`, and 25-job concurrent stress + RBAC tests.
- **Sprint 15:** Implemented `ContestModel` (server deadline enforcement, `allowAiMentor: false`, deterministic leaderboard), 1v1 `BattleModel`, college communities, educator classroom assignments, k-gram Jaccard `PlagiarismReportModel`, student appeals, and `ModerationPage`.
- **Sprint 14:** Implemented trace-grounded `mentor.service.ts` with English/Tamil 5-level progressive hints, uncertainty-labeled complexity reports, `AiMentorDrawer`, and `ProgressPage` DSA roadmap.
- **Sprint 13:** Implemented `ProblemModel`, `SubmissionModel`, 75 seeded Java challenges (`standard`, `function_signature`, `reverse_coding`, `predict_output`), Online Judge (`judge.service.ts`), `/problems` bank, and workspace `Submit` integration.

## [0.12.0] — Sprints 11–12: Advanced Algorithms & Partial Recovery (Milestone 4)

- **Sprint 12:** Added `PartialCodeRecovery.java` (`POST /api/executions/partial-recover`), non-mutating partial simulation, `compareTraces()` trace diffing, SHA-256 stale detection, and Monaco breakpoints.
- **Sprint 11:** Extended `SourceAstIndex` and `JdiTraceExecutor` for bitwise/array graphs; built DP, Backtracking, DSU, Segment/Fenwick Tree, Trie, and Bit Manipulation adapters & panels.

## [0.10.0] — Sprint 10: Trees, Graphs and Recursion

- Added `BinaryTreeHeapAdapter`, `GraphTraversalAdapter`, and `RecursionCallTreeAdapter` in `@codelens/visualization-core` with `callTree` tracking across `METHOD_CALL` and `METHOD_RETURN`.
- Built `TreeHeapPanel`, `GraphCytoscapePanel` (Cytoscape.js), `RecursionCallTreePanel`, and `ZoomableViewport` zoom/pan controls in `apps/web`.
- Added BFS, BST, and Recursive Fibonacci starter exercises.

## [0.9.0] — Sprint 9: Linear Data Structures

- Extended `JdiTraceExecutor` with cycle-safe `objectGraph` collection (`refId` aliasing, `next`/`prev` chains) and safe JDI backing-field inspection for `ArrayList`, `Stack`, `LinkedList`, `ArrayDeque`, `HashMap`, and `HashSet`.
- Added `ObjectGraphLinkedAdapter` and `CollectionStructuresAdapter` plus `ObjectGraphPanel` (Logical vs Memory Graph toggle) and `CollectionsPanel`.

## [0.8.0] — Sprint 8: Arrays, Strings and Matrices

- Added AST + JDI `ARRAY_ACCESS`, `ARRAY_UPDATE`, and `stringFocuses` tracking in `services/java-tracer`.
- Implemented `ArraySequenceAdapter` (D3 bar chart, boxes, prefix sums, configurable index markers, sliding window), `StringTilesAdapter`, and `MatrixGridAdapter`.

## [0.7.0] — Sprint 7: Basic Programming Visualizers (Milestone 3)

- Added JavaParser `SourceAstIndex` + JDI `PrintStream`/`Scanner` interception for character-by-character pattern output, `STDIN_READ`, branch `true`/`false` decisions, nested loop counters, and arithmetic changes.

## [0.6.0] — Sprint 6: Animation and Playback Architecture

- Implemented checkpointed `TraceTimelineEngine`, `VisualizationRegistry`, `GenericStateAdapter` fallback, and Motion-animated `VisualizationStage`.

## [0.5.0] — Sprint 5: Real Execution Trace Engine (JDI)

- Built `JdiTraceExecutor` (`jdk.jdi` `SocketListen`) producing Universal Trace Schema v1.0 traces.

## [0.4.0] — Sprint 4: Secure Compiler & Execution Service

- Built `JavaSandboxExecutor`, BullMQ execution queue/worker, cancellation, and `/api/executions` endpoints.

## [0.3.0] — Sprint 3: Professional Coding Workspace

- Built Monaco 3-panel resizable workspace with `/api/workspace/draft` persistence.

## [0.2.0] — Sprint 2: Authentication and Dashboard

- Implemented JWT/Redis auth, email verification, password reset, Google OAuth, 5-role RBAC, and dashboard/admin UI.

## [0.1.0] — Sprint 1: Project Initialization and Architecture

- Initialized monorepo, `java-tracer` service, Docker Compose, CI, and health checks.
