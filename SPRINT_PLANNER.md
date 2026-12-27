# CodeLens – Master Sprint Planner

> **Universal Code Execution and Animated Coding Learning Platform**
>
> - **Development Methodology:** Agile, sprint-based development
> - **Sprint Duration:** 2 weeks
> - **Planned Sprints:** 16 (32 weeks / ~8 months)
> - **Source Specification:** [CodeLens_Master_Sprint_Planner.docx](file:///Users/subarshan/Desktop/Project-001/CodeLens_Master_Sprint_Planner.docx)

---

## 1. Master Engineering Directives

CodeLens allows students to write their own code, provide input, compile it, execute it securely, and watch animated representations of **actual execution states**. It must **never** substitute predefined algorithm animations or fabricated traces for real program behavior.

### Mandatory Technology Stack

| Layer                        | Technology                                           |
| :--------------------------- | :--------------------------------------------------- |
| **Frontend / UI**            | React, TypeScript, Vite, Tailwind CSS, shadcn/ui     |
| **Editor**                   | Monaco Editor                                        |
| **Backend**                  | Node.js, Express.js, TypeScript                      |
| **Database / Caching**       | MongoDB, Mongoose, Redis                             |
| **Execution Jobs**           | BullMQ                                               |
| **Java Execution / Tracing** | JDK, JDI; standalone Java tracing service            |
| **Source Analysis**          | JavaParser; ASM where needed                         |
| **Animation / Visuals**      | Motion, SVG, D3.js, Cytoscape.js                     |
| **State / Communication**    | Zustand, Socket.IO                                   |
| **Isolation**                | Hardened container-based workers                     |
| **Testing / CI**             | Vitest, JUnit, Supertest, Playwright, GitHub Actions |

### Core Architecture Flow

```text
React Coding Workspace
  → Node.js API
  → Redis / BullMQ Execution Queue
  → Isolated Java Execution & Tracing Worker (JDK / JDI)
  → Normalized Trace Events (Universal Trace Schema)
  → Frontend State Reconstruction & Animation
```

Execution Modes (Strictly Separated):

- **Run:** Compiles and executes code, returning stdout/stderr/exit status.
- **Visualize:** Compiles with debug info and captures real normalized execution trace events.
- **Submit:** Judges code against visible and hidden test cases without generating full animation traces.

### Strict Development Rules

- [ ] Complete and test one sprint before beginning the next.
- [ ] Use real backend integrations for completed features, not mock implementations.
- [ ] Never generate fake execution traces or infer unobserved program states.
- [ ] Keep application logic, execution, tracing, and rendering independent.
- [ ] Use TypeScript strict mode, modular architecture, and documented schemas.
- [ ] Never expose credentials or execute student code in the main Node.js process.
- [ ] Preserve working functionality and run regression tests after changes.
- [ ] Report incomplete or unsupported features honestly.

---

## 2. Overall Sprint Roadmap

| Sprint | Weeks | Phase                                | Scope                                   | Priority      | Status    |
| :----: | :---: | :----------------------------------- | :-------------------------------------- | :------------ | :-------- |
| **1**  |  1–2  | Phase 1 – Platform foundation        | Project initialization & architecture   | P0 / critical | Completed |
| **2**  |  3–4  | Phase 1 – Platform foundation        | Authentication and dashboard            | Core          | Completed |
| **3**  |  5–6  | Phase 1 – Platform foundation        | Professional coding workspace           | Core          | Completed |
| **4**  |  7–8  | Phase 2 – Compilation & execution    | Secure compiler and execution service   | P0 / critical | Completed |
| **5**  | 9–10  | Phase 2 – Compilation & execution    | Real execution trace engine (JDI)       | P0 / critical | Completed |
| **6**  | 11–12 | Phase 3 – Universal visualization    | Animation and playback architecture     | P0 / critical | Completed |
| **7**  | 13–14 | Phase 3 – Universal visualization    | Basic programming visualizers           | Core          | Completed |
| **8**  | 15–16 | Phase 3 – Universal visualization    | Arrays, strings and matrices            | Core          | Completed |
| **9**  | 17–18 | Phase 4 – Advanced DSA intelligence  | Linear data structures                  | Core          | Completed |
| **10** | 19–20 | Phase 4 – Advanced DSA intelligence  | Trees, graphs and recursion             | Core          | Completed |
| **11** | 21–22 | Phase 4 – Advanced DSA intelligence  | Advanced algorithm visualization        | Core          | Completed |
| **12** | 23–24 | Phase 4 – Advanced DSA intelligence  | Partial-code simulation & debugging     | Core          | Completed |
| **13** | 25–26 | Phase 5 – Complete learning platform | Problem bank and online judge           | Core          | Completed |
| **14** | 27–28 | Phase 5 – Complete learning platform | AI mentor and personalized learning     | Core          | Completed |
| **15** | 29–30 | Phase 5 – Complete learning platform | Competitions and campus ecosystem       | Core          | Completed |
| **16** | 31–32 | Phase 6 – Production readiness       | Security, scaling and production launch | P0 / critical | Completed |

---

## 3. Detailed Sprint Breakdown

### Phase 1 – Platform Foundation

#### Sprint 1: Project Initialization and Architecture (Weeks 1–2 | P0 / Critical)

**Objective:** Establish a clean, scalable engineering foundation.

**Required Repository Layout:**

```text
codelens/
  apps/
    web/
    api/
    execution-worker/
  services/
    java-tracer/
  packages/
    trace-schema/
    shared-types/
    visualization-core/
  infrastructure/
  tests/
  docs/
  docker-compose.yml
```

**Checklist:**

- [x] Initialize React, TypeScript, and Vite (`apps/web`); create Express/TypeScript backend (`apps/api`).
- [x] Configure MongoDB/Mongoose, Redis, BullMQ worker (`apps/execution-worker`), and standalone Java service (`services/java-tracer`).
- [x] Configure environment variables with schema validation, ESLint, and Prettier.
- [x] Set up Docker Compose, automated testing (Vitest, Supertest, JUnit), and GitHub Actions.
- [x] Create health-check endpoints and shared execution trace schemas (`packages/trace-schema`).

**Acceptance Criteria:**

- [x] Frontend and backend start; database and Redis connections work.
- [x] Java worker starts independently; health endpoint responds.
- [x] Automated build and initial tests pass; README explains local setup.

---

#### Sprint 2: Authentication and Dashboard (Weeks 3–4 | Core Development)

**Objective:** Build user management and application navigation.

**User Roles:**

- `student`: Learn, practise and visualize
- `educator`: Manage classes and assignments
- `problem_setter`: Create and review coding problems
- `moderator`: Moderate discussions and reports
- `admin`: Manage the platform

**Checklist:**

- [x] Registration, login, password hashing, JWT access and refresh tokens.
- [x] Google OAuth, email verification, forgot/reset password.
- [x] Role-based access control (RBAC), student profile, and main dashboard.
- [x] Sidebar navigation, dark/light themes, and responsive layout.
- [x] Admin access and server-side role enforcement.

**Acceptance Criteria:**

- [x] Authentication lifecycle works; protected routes reject unauthorized requests.
- [x] Backend enforces role permissions; user data persists after logout/login.

---

#### Sprint 3: Professional Coding Workspace (Weeks 5–6 | Core Development)

**Objective:** Create the main coding interface.

- [x] Integrate Monaco Editor, syntax highlighting, autocompletion, and line numbers.
- [x] Resizable panels, full-screen editor, editor settings, and keyboard shortcuts.
- [x] Custom input and output consoles; Run, Visualize, and Submit controls.
- [x] Automatic code saving and visualization panel framework.
- **Acceptance:** Students can write and save code; panels resize; I/O interfaces work; preferences persist; unconnected execution features clearly marked.

---

### Phase 2 – Compilation and Execution Engine (Highest Technical Priority)

#### Sprint 4: Secure Compiler and Execution Service (Weeks 7–8 | P0 / Critical)

**Objective:** Compile and execute real student-written Java code. (**Milestone 1: Working online Java compiler**)

- [x] Create execution worker; implement Java compilation and diagnostics.
- [x] Accept stdin, capture stdout and stderr, support custom test cases.
- [x] Configure isolated execution environments with CPU, memory, and timeout limits.
- [x] Restrict filesystem access and disable outbound networking for student programs.
- [x] Implement cancellation, cleanup, Redis integration, and BullMQ scheduling.
- **APIs:** `POST /api/executions`, `GET /api/executions/:id`, `DELETE /api/executions/:id`, `GET /api/executions/:id/events`.
- **Acceptance:** Valid Java produces output; syntax/runtime errors report accurately; infinite loops terminate; memory & FS bounded; concurrent jobs isolated.

#### Sprint 5: Real Execution Trace Engine (Weeks 9–10 | P0 / Critical)

**Objective:** Capture real Java execution states. (**Milestone 2: Real code-to-trace generation**)

- [x] Integrate JDI and compile source with debugging information (`-g`).
- [x] Launch isolated debuggable JVM; capture source locations, local variables, and arrays.
- [x] Inspect object fields and references; capture method calls, returns, and exceptions.
- [x] Track output events, normalize trace JSON (`schemaVersion: "1.0"`), preserve source-code version mapping.
- [x] Enforce trace size and object-depth limits.
- **Acceptance:** Recorded states match real execution; deterministic runs produce identical traces; unsupported ops explicitly identified; zero invented state.

---

### Phase 3 – Universal Visualization Engine

#### Sprint 6: Animation and Playback Architecture (Weeks 11–12 | P0 / Critical)

**Objective:** Convert execution events into reusable visual states.

- [x] Build universal event processor, state reconstruction, and visualization registry.
- [x] Implement playback controls: play, pause, step forward/backward.
- [x] Add execution timeline, speed adjustment (`0.25×`, `0.5×`, `1×`, `1.5×`, `2×`, `4×`), and periodic state checkpoints.
- [x] Synchronize code highlighting and multiple visual panels; generic fallback.
- **Acceptance:** Every step inspectable; rewind reconstructs prior state; source highlight & visuals synchronized; language-independent engine.

#### Sprint 7: Basic Programming Visualizers (Weeks 13–14 | Core)

**Objective:** Support beginner-level Java programming. (**Milestone 3: First working animated coding platform**)

- [x] Variables (create/update/remove), arithmetic operand/result changes.
- [x] Conditions (true/false branches), `for`/`while` loop counters & iteration tracking.
- [x] Nested loops (independent counters) and progressive pattern output.
- [x] Console input consumption and output generation.

#### Sprint 8: Arrays, Strings and Matrices (Weeks 15–16 | Core)

**Objective:** Support common beginner DSA structures.

- [x] Indexed arrays, access highlights, updates, multiple arrays, copy/swap animations.
- [x] String character tiles and substring highlights.
- [x] Matrix grid, traversal, row/column highlights, and transformations.
- [x] Array-to-bar-chart view, configurable index markers, sliding-window overlays, prefix sums, generic fallback.

---

### Phase 4 – Advanced DSA Intelligence

#### Sprint 9: Linear Data Structures (Weeks 17–18 | Core)

**Objective:** Visualize runtime objects, references, and Java collections.

- [x] Singly/doubly/circular linked lists; Stack, Queue, Deque; HashMap, HashSet; ArrayList.
- [x] Stable object identities, shared references, nulls, cycle detection, collection adapters.

#### Sprint 10: Trees, Graphs and Recursion (Weeks 19–20 | Core)

**Objective:** Support nonlinear structures and synchronized views.

- [x] Binary tree, BST, heaps/priority queues, tree traversals.
- [x] Adjacency-list & adjacency-matrix adapters (directed/undirected, weighted).
- [x] BFS/DFS synchronized views; recursion call stack and call-tree generation; zoom/pan.

#### Sprint 11: Advanced Algorithm Visualization (Weeks 21–22 | Core)

**Objective:** Introduce semantic tracing and specialized adapters.

- [x] AST analysis & safe instrumentation for supported expressions and array accesses.
- [x] DP table and backtracking renderers.
- [x] Monotonic stack, trie, segment tree, Fenwick tree, DSU, shortest-path, bit-manipulation.

#### Sprint 12: Partial-Code Simulation and Debugging Intelligence (Weeks 23–24 | Core)

**Objective:** Implement signature differentiation. (**Milestone 4: Advanced CodeLens visualization MVP**)

- [x] Detect incomplete code; recover supported missing syntax and executable prefixes in temporary copy.
- [x] Selected-block simulation, runtime exception visuals, breakpoints, variable inspection.
- [x] Compare traces across code versions; stale trace detection.

---

### Phase 5 – Complete Coding Learning Platform

#### Sprint 13: Problem Bank and Online Judge (Weeks 25–26 | Core)

- [x] Problem management, difficulty/topic filters, search, bookmarks, daily challenges, streaks.
- [x] Function-signature exercises, test harness generation, visible/hidden test judging.
- [x] 50+ original tested problems (75 curated Java problems seeded); reverse coding & predict-the-output challenges.

#### Sprint 14: AI Mentor and Personalized Learning (Weeks 27–28 | Core)

- [x] Trace-grounded AI mentor explanations (Tamil & English modes) with 5-level progressive hints.
- [x] Personalized DSA roadmap, topic progress, weaknesses, daily recommendations, runtime/memory & complexity reports.

#### Sprint 15: Competitive Programming and Campus Ecosystem (Weeks 29–30 | Core)

**Milestone 5:** Complete coding education and competitive platform.

- [x] Weekly contests, server-controlled timers, leaderboards, rating system, 1v1 battles, private competitions.
- [x] College communities, faculty dashboard, classroom assignments, intercollege leaderboard.
- [x] Plagiarism similarity analysis, moderation, appeals, shareable achievements.

---

### Phase 6 – Production Readiness

#### Sprint 16: Security, Performance and Deployment (Weeks 31–32 | P0 / Critical)

- [x] Security review, hardened execution isolation, auth/authz tests, rate limits.
- [x] Distributed workers, autoscaling design, DB indexes, queue monitoring.
- [x] Trace expiration (`expiresAt` TTL), backups/restore, feedback collection, load/API latency verification.

---

### Phase 7 – Edge Case & Adversarial Hardening (Sprints 17–20)

Detailed specification and 72-case matrix planned in [docs/EDGE_CASE_SPRINT_PLAN.md](file:///Users/subarshan/Desktop/Project-001/docs/EDGE_CASE_SPRINT_PLAN.md) from [CodeLens_Edge_Case_Specification.md](file:///Users/subarshan/Desktop/Project-001/CodeLens_Edge_Case_Specification.md):

- **Sprint 17 (Completed):** Immutable attempt state model (`jobPhase`, `programOutcome`, `traceCoverage`), atomic cancel/finish transition (`EC-09-05`), before/after trace timing (`EC-04`), and First Integration Test fixture (`2 5 9` aliased swap + failure variants).
- **Sprint 18 (Completed):** Blank/comment compile guards (`EC-01`), batch & optional interactive stdin channels with chunk dedup (`EC-02`), and `output_limit` / truncated trace resource telemetry (`EC-03`).
- **Sprint 19 (Completed):** Structure-inference precedence & custom field mapping (`EC-05`), UTF-16 Tamil/emoji indices & animation seek/swap precision (`EC-06`, `EC-07`, `EC-08`).
- **Sprint 20 (Completed):** `Idempotency-Key` & unique contest award locks (`EC-11`), `-proc:none` / fail-closed sandbox / ANSI sanitization (`EC-10`), judge comparator policies & `needs_rejudge` (`EC-12`), and completion report in [docs/EDGE_CASE_COMPLETION_REPORT.md](file:///Users/subarshan/Desktop/Project-001/docs/EDGE_CASE_COMPLETION_REPORT.md).
- [ ] **Targets:** Regular API < 300 ms, Playback 60 FPS (small scenes), 25 concurrent jobs initial validation, 5,000 max steps default, 99.9% availability target.

---

## 4. Milestones & Release Strategy

| Week | Milestone              | Scope                                       | Audience                    |
| :--: | :--------------------- | :------------------------------------------ | :-------------------------- |
|  4   | Application Foundation | Authentication, dashboard, database         | Internal                    |
|  8   | Online Compiler        | Secure Java compilation & execution         | Internal                    |
|  14  | Alpha                  | Sprints 1–7 (Animated beginner platform)    | Classmates                  |
|  24  | Early / Advanced Beta  | Sprints 1–12 (DSA, debugging, partial exec) | SKCET & colleges            |
|  30  | Learning Ecosystem     | Sprints 1–15 (Problems, AI, contests)       | Campus community            |
|  32  | Release Candidate      | Sprints 1–16 (Security, load, launch)       | Public (Tamil Nadu → India) |

---

## 5. Definition of Done (Every Sprint)

- [ ] All mandatory sprint deliverables implemented and verified.
- [ ] Unit and integration tests pass; build completes successfully.
- [ ] No known critical security issues remain.
- [ ] Existing functionality has not regressed.
- [ ] API and architectural documentation updated.
- [ ] Known limitations and unfinished work reported honestly.
- [ ] Acceptance criteria validated before the next sprint begins.
