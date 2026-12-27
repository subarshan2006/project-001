# CodeLens 2D and 3D visualization plan

Engineering handoff for the existing Java-first, React and Node.js project. This is a design and acceptance specification. All scenarios are pending until tested against an implementation.

## First demo to build

Open a Java triangle program with n = 4. Pause immediately after the second star of row 3. Five stars should be visible, with rows of 1, 2 and 2. The third star in row 3 has not been printed. Show i = 3, j = 2 and the source print statement for a confirmed post-print event. Switch to 3D. Keep the same five stars, output including spaces, line, input, selection and event cursor. Step back across that write, verify four visible stars, and return to 2D. Resume to ten stars. Repeat with the inner condition changed from <= to <. The first row is blank and the total is six. The output must reveal the mistake.

Use this program as an integration fixture. The renderer must also work on unfamiliar source programs.

```java
public class Main {
    public static void main(String[] args) {
        int n = 4;
        for (int i = 1; i <= n; i++) {
            for (int j = 1; j <= i; j++) {
                System.out.print("* ");
            }
            System.out.println();
        }
    }
}
```

A recording with one initialization, five outer checks, fourteen inner checks, ten print calls and four newlines has 34 teaching steps. That count describes one grouping choice. Real compiler and debugger events may give another count. Never hardcode 34, the number of stars, the shape or the number of source lines. If only output chunks are available, keep their original timing. Character-by-character reveal is a visual effect, not evidence of separate Java statements. At completion, put i = 5 under “Last condition” only when observed. A loop-local i is out of scope after that loop.

## Architecture and delivery rules

1. **Ingest and validate.** Check schema version, run ID, attempt ID, contiguous sequence, source version and input version. Keep a distinct trace coverage status. If an event is unavailable, say so. A missing value, null, zero and an uninitialized view have distinct meanings.
2. **Reconstruct.** A pure reducer applies events to an object table, frame stack, console buffer and source location. For backward seeks, restore a preceding checkpoint and replay deltas. Start with a checkpoint every 100 events, then adapt to bytes and reconstruction time. Use structural sharing or paged arrays. Never clone a huge array for each comparison.
3. **Make a view model.** Derive stable entity IDs, cell addresses, visible relations, source anchors, action labels and a text description. Represent an array cell by object ID and index. Represent graph and list nodes by object identity. Track a moving value separately only if the trace establishes the relationship.
4. **Render one active scene.** Start with SVG plus HTML for small scenes. Use a virtualized Canvas 2D view for dense grids. Lazy-load React Three Fiber for 3D. The inactive renderer does no continuous work. Keep variable cards, source, actions and accessible text in ordinary HTML outside WebGL.
5. **Keep time centrally.** One controller owns the committed step, transition target, progress and playback rate. Use an elapsed-time clock. In an animated transition, keep the last committed step available and label the action in progress. Commit all panels together. Pause snaps to the displayed target step. Seek cancels any unfinished animation and renders the requested step immediately. Ignore stale completion callbacks using a generation ID.
6. **Switch or recover.** Save selection by logical ID, retain a camera per view and preserve the active cursor. On a mode change, settle the target step, pause and reproject the same state. Never issue another compile, execute or judge request. If 3D fails, open usable 2D with a short explanation. Preserve the trace even when neither graphics surface works.
7. **Make replay inspectable.** Provide Previous, Next, Play, Pause, Restart, Jump to step, Fit view and Follow active. Keep Pause playback separate from Stop execution. Let students jump between writes, loop iterations, method calls, errors and output changes when recorded. In summary mode, show the range of grouped events and let the user expand it.

## Visual rules for the component library

| Topic | Default 2D view | Optional 3D view | Keep visible |
|---|---|---|---|
| Pattern output | Faithful monospace grid with a caret and optional whitespace marks | Shallow blocks with the actual printed glyph on the front face | Raw console, line breaks, latest write |
| Array, search, sort | Fixed index row, value changes, optional bars | Shallow, aligned tiles with floating pointer labels | Indices, numeric values and changed cells |
| Strings | Character groups and raw Java index mapping | Flat text tiles, without forced rotation | Selected range, UTF-16 offset and full text |
| Matrix and DP | Grid with frozen headers and focus crosshair | Separated planes only for a real third axis or labeled history | Row, column, value and observed dependencies |
| Linked list | Node IDs and labeled arrows with detached fragments | Offset lanes to inspect multiple references | Active references, null links and cycles |
| Stack and deque | Top, front and rear with operation history | Open-sided stack with a side list of hidden items | Exact order and end being modified |
| Tree and heap | Stable branches plus heap array where applicable | Selectable subtree depth layers | Parent, child direction, node ID and current path |
| Graph and BFS | Stable positions, selectable edges and synchronized queue | Optional actual BFS depth layers with a legend | Disconnected nodes, edge direction and weight |
| Recursion and backtracking | Call stack and current frame, board and undo | Exploded stack or labeled recursion depth | Frame IDs, parameters, return and rollback |

**Clarity.** Use a neutral surface and strong text contrast. Add an outline plus Read, Write, Compare or Error labels. Reserve check marks for verified success. Keep expected output in a separate comparison layer, hidden by default. A completed write is not proof of a correct answer. Use a legible constant-size text overlay and a persistent inspector for long values. Keep the selected and failing elements visible ahead of decorative labels.

**Motion.** Start around 120 ms for focus changes and 220–300 ms for a single move at normal speed. A loop can repeat without moving the camera. Avoid automatic orbit and bounce. At higher playback speeds shorten decorative transitions, batch rendering to the next paint and preserve all recorded steps for inspection. Offer instant transitions and an explicit reduced-motion setting. These are tunable starting values.

## Acceptance matrix

IDs beginning with V are proposed visual tests. P0 issues block release of the affected feature. P1 issues require a fix or a documented usable fallback before broad rollout. Every case below starts pending.

### 1. Trace and visual accuracy

| ID | Priority | Test condition | Acceptance check |
|---|---|---|---|
| V01 | P0 | Wrong swap writes [5,9] → [9,9] → [9,9] | Keep the duplicate values. Show the second write only if captured. A separate expected layer may show [9,5]. |
| V02 | P0 | Two variables reference one array | An update through b changes what a sees. Both modes draw one object or clearly identify the same object ID. |
| V03 | P0 | A line includes a read, a write and i++ | Use observed event order. Without probes, show line-level snapshots and avoid fabricating a detailed order. |
| V04 | P0 | A condition short-circuits | Do not show an unread operand or animate a skipped write. Identify a skipped branch only with supporting evidence. |
| V05 | P0 | Access at index -1 or length | A pointer may sit outside the array. Highlight a failed access only when attempted. Never add an extra cell to fit it. |
| V06 | P0 | Caught exception followed by recovery | Keep the last valid geometry and the actual exception event. Continue on the captured catch path and show the true result. |

### 2. 2D layout and typography

| ID | Priority | Test condition | Acceptance check |
|---|---|---|---|
| V07 | P0 | Empty, single and 100,000-cell arrays | Give the empty state a label. Center a single element. Window large arrays and preserve absolute indices and a jump control. |
| V08 | P1 | Repeated values, negatives and all-zero values in a bar chart | Use a visible zero baseline and a safe scale for zero range. Preserve equal bars and exact labels. |
| V09 | P0 | Several pointers at one index or crossed bounds | Stack labels with separate arrowheads. Show an empty range for crossed bounds. Do not slide labels onto the wrong cell. |
| V10 | P0 | Ragged matrix with a null row and empty row | Draw actual row lengths, null and empty indicators. Keep original coordinates and exclude nonexistent cells from navigation. |
| V11 | P0 | Long integers, long strings, Tamil text and emoji | Measure text after fonts load. Preserve full text in the inspector and map displayed glyph groups to Java UTF-16 offsets. Avoid rounding Java long values in JSON. |
| V12 | P0 | Pattern contains leading spaces, blank rows, tabs, * or # | Use the captured characters. Preserve the original text, selectable whitespace markers and blank rows. Distinguish wrap from newline. |
| V13 | P1 | Narrow split panel, 200% zoom or phone rotation | Recompute layout from container size, preserve active focus and allow scrolling. Never shrink the whole scene until unreadable. |
| V14 | P0 | Resize or change display density, then click a cell | Update canvas backing dimensions and inverse coordinate transforms. Confirm pointer and keyboard selection resolve to the same cell. |

### 3. 3D projection and interaction

| ID | Priority | Test condition | Acceptance check |
|---|---|---|---|
| V15 | P1 | A foreground node hides the selected node | Offer isolate, slice or temporary fade. Show the selected node ID in the inspector. Keep an immediate front-view reset. |
| V16 | P1 | Camera approaches edge-on or flips the scene | Limit orbit for grids, keep world orientation legible and display row and column axes. A reset restores a known reading view. |
| V17 | P1 | Labels overlap, rotate away or shrink with depth | Project priority labels into screen space. Resolve collisions with offsets and leader lines. Keep full values in a list. |
| V18 | P1 | A wide tree or long list clips at the camera boundary | Fit measured bounds on explicit Fit. Recalculate clipping planes. Preserve a manual camera and use a direction indicator for offscreen updates. |
| V19 | P1 | Selection highlight flickers against the tile | Avoid coplanar highlight meshes. Use a material change or an outline at a safe depth. Verify at closest and farthest supported zoom. |
| V20 | P0 | Click after pan, zoom, instancing or a filtered reorder | Use the current canvas rectangle and camera. Map instance indices back to stable entity IDs. A drag must not trigger a selection. |
| V21 | P0 | Graphics context is lost or WebGL never initializes | Pause, retain the event cursor and open 2D. Recreate resources for a later 3D retry. Prove the switch sends zero new execution requests. |
| V22 | P1 | 3D height is decorative or obscures negative numbers | Use shallow uniform depth by default. Encode a quantity with height only with units, a baseline, a legend and an exact value. |

### 4. Playback and mode changes

| ID | Priority | Test condition | Acceptance check |
|---|---|---|---|
| V23 | P0 | Toggle 2D and 3D in the middle of a print | Settle the target step once and pause. Verify one added character, matching variable values and unchanged run and attempt IDs. |
| V24 | P0 | Drag the timeline repeatedly while playing | Cancel stale transitions. The last requested step wins. No callback can overwrite the chosen scene after release. |
| V25 | P0 | Go back across a function return and console write | Restore the correct stack frame, object references and console text. No new input reads or runtime side effects occur. |
| V26 | P0 | Switch from 0.25× to 8× during playback | Rescale remaining time. Preserve the same event order and final state. Every recorded event stays reachable with Next. |
| V27 | P0 | Tab hidden for a minute or device suspended | Pause local playback when hidden, reset the clock on visibility change and avoid fast-forwarding the recording. Execution limits remain independent. |
| V28 | P0 | New source or input while a delayed result arrives | Keep the old recording linked to its source. Never highlight the edited buffer using stale line numbers or apply events from the former run. |
| V29 | P0 | Repeated events, missing event or reconnect | Deduplicate, pause at gaps and request the missing range or a checkpoint. Mark coverage incomplete if reconstruction fails. |
| V30 | P0 | Recording reaches the event budget | End playback at the last known state. Label the truncation and keep any later program result separate from the scene. |

### 5. Advanced structures

| ID | Priority | Test condition | Acceptance check |
|---|---|---|---|
| V31 | P0 | A linked list temporarily disconnects during reversal | Render fragments still reachable from prev, curr and next, including shared tails. Keep node identities stable as arrows change. |
| V32 | P0 | A cycle is presented as a tree | Detect back edges and shared children by object ID. Use a graph fallback and explain why. Stop recursive expansion. |
| V33 | P0 | Equal-valued nodes or stack entries | Keep separate identities and original indices. Compare [2,2,1] with strict and non-strict pop conditions. |
| V34 | P0 | A graph has self-loops, parallel edges, zero weight or disconnected nodes | Use distinct edges, explicit no-edge semantics and directed arrows. Preserve actual visits, including repeat visits caused by buggy code. |
| V35 | P0 | A BFS queue changes without a graph layout change | Update the active node, queue and visited set from the same step. Do not recalculate all positions on every visit. |
| V36 | P0 | A DP cell is zero, overwritten or unobserved | Distinguish initial zeros from observed writes. Highlight dependency arrows only when supported by reads. Undo restores the exact previous cell. |
| V37 | P0 | Recursive functions reuse parameter names | Use separate frame IDs. Collapse inactive branches with a count. Show arguments and returns for the active frame without merging equal values. |
| V38 | P0 | A 2D array might represent a board, graph or ordinary grid | Validate manual mapping or problem metadata. Default to the raw grid when uncertain. Never infer graph edges from the variable name. |

### 6. Efficiency, device support and access

| ID | Priority | Test condition | Acceptance check |
|---|---|---|---|
| V39 | P1 | A dense scene updates a single value | Update only the changed items and dependent markers. Profile draw calls and mounted elements with the viewport fixed as full data size increases. |
| V40 | P1 | Playback remains paused for 30 seconds | After settling, the app animation loop is idle. Resizing, moving the camera and stepping each request an appropriate redraw. |
| V41 | P1 | Open, close and switch visualizers 20 times | Release owned resources, observers and listeners. Compare memory after warm-up. Investigate monotonic growth in active textures, geometries, listeners or canvases. |
| V42 | P1 | Slow device, battery saver or repeated missed frames | Reduce shadows, effects and render resolution in stages. Retain text clarity and offer 2D. Use a cooldown to prevent rapid quality changes. |
| V43 | P0 | Student uses reduced motion or cannot distinguish colors | Skip camera motion, fades and travel. Keep event meaning through text, icons, borders and before/after values. |
| V44 | P0 | Keyboard-only or touch-only navigation | All controls have labels and visible focus. Avoid hover-only information. Support explicit zoom buttons and keep shortcuts out of the code editor. |
| V45 | P0 | Screen-reader use | Offer an HTML value table, ordered event list and step summary. Announce manual steps and errors without flooding live regions during fast playback. |
| V46 | P0 | Slow connection or failed 3D module download | Keep the existing 2D scene interactive during lazy load. On failure retain the same step, provide a retry and avoid losing input or source. |

## Efficiency plan and measurement

Use one scene plus an HTML inspector. Do not keep a second hidden GPU canvas rendering. Cache the static grid and re-render the changing overlay only. For large arrays, keep visible cells plus a small overscan region. Maintain a logical-node-to-instance mapping in 3D, share assets, use instancing and draw only on demand. Handle source edits and selection in React. Keep per-frame interpolation outside React application state. Move graph layout or checkpoint reconstruction to a Web Worker if profiling shows long main-thread tasks. Discard outdated worker replies by run and generation.

**Proposed measurement protocol.** Record browser, device, power mode, canvas resolution, display refresh rate and trace size. Use a production build, warm it up and repeat each workload three times. Measure tracing time separately from browser playback. Report p95, the value below which 95% of measurements fall. These budgets are proposed starting points for the pilot, not measured results.

| Workload | Proposed decision rule |
|---|---|
| Small scene on a 60 Hz laptop, 100 visible tiles | Aim for smooth 60 FPS. Start with a 16.7 ms frame budget. Record long frames and p95 frame time separately. |
| Lower-powered laptop or phone | Aim for 30 FPS in simplified mode, about 33.3 ms per frame. Offer 2D if controls or text become hard to use. |
| 5,000 event replay, 100 random seeks | Target p95 under 100 ms for a local seek and exact state equality at all sampled cursors. Measure replay from zero against checkpoints. |
| 100,000 logical array entries with 100 visible | Verify mounted cells and GPU instances scale with the visible window plus overscan. Show omitted or unavailable data explicitly. |
| 20 switches between modes at random steps | No extra execution requests, no changed source version, no cursor drift and no duplicated output. |
| Large graph, 1,000 nodes and 3,000 edges | Measure first layout and selection time. Limit the initial view to a labeled neighborhood if full detail is unreadable. Provide full counts and a searchable list. |

**Quality adaptation.** As a starting policy, if the frame budget is exceeded for two sustained seconds during playback, disable live shadows and expensive post-processing. If still slow, reduce the 3D drawing-buffer resolution while retaining full-resolution HTML text. Then simplify distant nodes or offer a one-click 2D switch. Reassess after a stable interval. Never discard a semantic step, change the source or alter the verdict as a performance optimization.

## Sprint order and release checks

| Sprint | Deliverable | Proof before enabling |
|---|---|---|
| 5–6 | Run identity, state reducer, trace coverage, timing, seek and cancellation | Forward replay equals checkpoint replay. No stale event appears after a seek. |
| 7–8 | 2D stars, arrays, strings and matrices, accessible controls and exact whitespace | Run the triangle, incorrect swap and Unicode fixtures. Confirm the source and console match. |
| 8–9 | Lazy 3D renderer for the same scenes, mode switch and GPU recovery | Pause after five stars, switch modes and simulate context loss. Keep the exact cursor. |
| 9–11 | References, linear structures, tree, graph, recursion and DP | Verify cycles, duplicate values, disconnected components and matrix ambiguity. |
| 12 and 16 | Stale source and input protection, low-power modes, accessibility, load and recovery | Run all applicable tests in a production build. Publish hardware, trace sizes, limitations and results. |

**Agent handoff.** Begin with the first demo and keep a per-case test log. Use Vitest for state and clock behavior, browser tests for interaction and recovery, and measured device runs for frame costs. At fixed steps compare logical IDs, values, visible cells, pointers, source location, output and coverage against independently reviewed expected results. Then verify displayed labels and selection in each renderer. Use stable-camera screenshots for clipping, overlap and contrast. Screenshot comparison alone cannot prove correct execution. Keep test recordings isolated from real student runs. Report each case as pending, passed, failed, blocked or deferred and include the test name, device and evidence.

**Student pilot.** Ask students to predict the next value in a faulty swap and identify why a nested loop prints a blank first row. Alternate which view they use first. Compare correct explanations, completion time, view changes and reported confusion. Use the results to choose defaults for each topic.

## Primary engineering references

- [React Three Fiber performance guidance](https://r3f.docs.pmnd.rs/advanced/scaling-performance)
- [Three.js resource cleanup](https://threejs.org/manual/pages/cleanup.html)
- [MDN Canvas optimization](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas)
- [MDN WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)
- [MDN WebGL context restoration](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextrestored_event)
- [MDN animation frame timing](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
- [W3C guidance on motion](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)
- [W3C guidance on use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

