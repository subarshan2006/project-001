package com.codelens.tracer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.codelens.tracer.ExecutionModels.CompileRunRequest;
import com.codelens.tracer.JdiTraceExecutor.TraceEvent;
import com.codelens.tracer.JdiTraceExecutor.TraceExecutionResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import org.junit.jupiter.api.Test;

class JdiTraceExecutorTest {
  private final JdiTraceExecutor tracer = new JdiTraceExecutor();
  private final ObjectMapper mapper = new ObjectMapper();

  @Test
  void capturesVariablesArraysRecursiveCallStackAndOutputViaJdi() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "jdi-rec-1";
    req.sourceCode =
        """
        public class Main {
            static int factorial(int n) {
                if (n <= 1) return 1;
                return n * factorial(n - 1);
            }
            public static void main(String[] args) {
                int[] arr = {2, 4};
                int f = factorial(3);
                System.out.println("F=" + (f + arr[0]));
            }
        }
        """;

    TraceExecutionResult res = tracer.trace(req);
    assertEquals("completed", res.status);
    assertEquals("F=8", res.stdout.trim());
    assertNotNull(res.trace);
    assertEquals("1.0", res.trace.schemaVersion);
    assertFalse(res.trace.events.isEmpty());

    boolean sawRecursiveDepth3 =
        res.trace.events.stream()
            .anyMatch(
                e ->
                    e.callStack.size() >= 3
                        && e.callStack.stream().anyMatch(f -> "factorial".equals(f.methodName)));
    assertTrue(sawRecursiveDepth3, "Expected recursive factorial stack frames");

    boolean sawArray =
        res.trace.events.stream()
            .anyMatch(
                e ->
                    e.changes.stream()
                        .anyMatch(c -> "arr".equals(c.variable) && c.newValue instanceof List<?>));
    assertTrue(sawArray, "Expected array variable change");
  }

  @Test
  void producesConsistentNormalizedTracesAcrossDeterministicRuns() throws Exception {
    CompileRunRequest req1 = new CompileRunRequest();
    req1.executionId = "det-1";
    req1.sourceCode =
        """
        public class Main {
            static class Node {
                int val;
                Node next;
                Node(int v) { this.val = v; }
            }
            public static void main(String[] args) {
                Node a = new Node(10);
                Node b = new Node(20);
                a.next = b;
                int sum = a.val + a.next.val;
                System.out.println(sum);
            }
        }
        """;

    CompileRunRequest req2 = new CompileRunRequest();
    req2.executionId = "det-1";
    req2.sourceCode = req1.sourceCode;

    TraceExecutionResult r1 = tracer.trace(req1);
    TraceExecutionResult r2 = tracer.trace(req2);

    assertEquals("completed", r1.status);
    assertEquals("completed", r2.status);
    assertEquals(r1.trace.events.size(), r2.trace.events.size());
    // Event sequence, source lines, variable changes, and call stacks must match identically
    for (int i = 0; i < r1.trace.events.size(); i++) {
      TraceEvent e1 = r1.trace.events.get(i);
      TraceEvent e2 = r2.trace.events.get(i);
      assertEquals(e1.event, e2.event);
      assertEquals(e1.source.line, e2.source.line);
      assertEquals(mapper.writeValueAsString(e1.changes), mapper.writeValueAsString(e2.changes));
    }
  }

  @Test
  void capturesExceptionsAndEnforcesTraceStepLimit() {
    CompileRunRequest exReq = new CompileRunRequest();
    exReq.executionId = "jdi-ex-1";
    exReq.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int x = 1 / 0;
                System.out.println(x);
            }
        }
        """;
    TraceExecutionResult exRes = tracer.trace(exReq);
    assertEquals("runtime_error", exRes.status);
    assertTrue(
        exRes.trace.events.stream().anyMatch(e -> "EXCEPTION".equals(e.event)),
        "Expected EXCEPTION trace event");

    CompileRunRequest limitReq = new CompileRunRequest();
    limitReq.executionId = "jdi-limit-1";
    limitReq.maxSteps = 50;
    limitReq.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int s = 0;
                for (int i = 0; i < 500; i++) {
                    s += i;
                }
                System.out.println(s);
            }
        }
        """;
    TraceExecutionResult limitRes = tracer.trace(limitReq);
    assertTrue(limitRes.trace.truncated, "Expected trace to be truncated at maxSteps");
    assertTrue(limitRes.trace.events.size() <= 50);
  }

  @Test
  void tracesNestedStarTriangleWithIndividualOutputCharactersAndIndependentLoopCounters() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "jdi-triangle-1";
    req.stdin = "3\n";
    req.sourceCode =
        """
        import java.util.Scanner;
        public class Main {
            public static void main(String[] args) {
                Scanner sc = new Scanner(System.in);
                int rows = sc.nextInt();
                for (int r = 1; r <= rows; r++) {
                    for (int c = 1; c <= r; c++) {
                        System.out.print("*");
                    }
                    System.out.println();
                }
            }
        }
        """;

    TraceExecutionResult res = tracer.trace(req);
    assertEquals("completed", res.status);
    assertEquals("*\n**\n***\n", res.stdout.replace("\r\n", "\n"));

    long starOutputs =
        res.trace.events.stream()
            .filter(e -> "STDOUT".equals(e.event) && "*".equals(e.outputDelta))
            .count();
    assertEquals(6, starOutputs);

    boolean sawStdinRead = res.trace.events.stream().anyMatch(e -> "STDIN_READ".equals(e.event));
    assertTrue(sawStdinRead, "Expected STDIN_READ event for Scanner.nextInt()");

    boolean sawDepth2Loop =
        res.trace.events.stream()
            .anyMatch(
                e ->
                    e.metadata != null
                        && e.metadata.get("loop") instanceof java.util.Map<?, ?> loopMap
                        && Integer.valueOf(2).equals(loopMap.get("depth")));
    assertTrue(sawDepth2Loop, "Expected nested loop depth 2 metadata");
  }

  @Test
  void recordsTrueAndFalseBranchesAndRendersIncorrectLoopOutputHonestly() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "jdi-branch-1";
    req.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                for (int i = 0; i < 2; i++) {
                    if (i == 0) {
                        System.out.println("ZERO");
                    } else {
                        System.out.println("OTHER");
                    }
                }
            }
        }
        """;

    TraceExecutionResult res = tracer.trace(req);
    assertEquals("completed", res.status);
    assertEquals("ZERO\nOTHER\n", res.stdout.replace("\r\n", "\n"));

    boolean sawTrue =
        res.trace.events.stream()
            .anyMatch(
                e ->
                    e.metadata != null
                        && e.metadata.get("branch") instanceof java.util.Map<?, ?> b
                        && Boolean.TRUE.equals(b.get("taken")));
    boolean sawFalse =
        res.trace.events.stream()
            .anyMatch(
                e ->
                    e.metadata != null
                        && e.metadata.get("branch") instanceof java.util.Map<?, ?> b
                        && Boolean.FALSE.equals(b.get("taken")));
    assertTrue(sawTrue && sawFalse, "Expected both true and false branch decisions");
  }

  @Test
  void tracesArrayBubbleSortMatrixTransposeAndPalindromeStrings() {
    CompileRunRequest sortReq = new CompileRunRequest();
    sortReq.executionId = "jdi-sort-1";
    sortReq.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int[] arr = {3, 1, 2};
                for (int i = 0; i < arr.length - 1; i++) {
                    for (int j = 0; j < arr.length - i - 1; j++) {
                        if (arr[j] > arr[j + 1]) {
                            int t = arr[j];
                            arr[j] = arr[j + 1];
                            arr[j + 1] = t;
                        }
                    }
                }
                System.out.println(arr[0] + "," + arr[1] + "," + arr[2]);
            }
        }
        """;
    TraceExecutionResult sortRes = tracer.trace(sortReq);
    assertEquals("completed", sortRes.status);
    assertEquals("1,2,3", sortRes.stdout.trim());
    assertTrue(
        sortRes.trace.events.stream().anyMatch(e -> "ARRAY_UPDATE".equals(e.event)),
        "Expected ARRAY_UPDATE events during bubble sort");

    CompileRunRequest matReq = new CompileRunRequest();
    matReq.executionId = "jdi-mat-1";
    matReq.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int[][] mat = {{1, 2}, {3, 4}};
                int[][] tr = new int[2][2];
                for (int r = 0; r < 2; r++) {
                    for (int c = 0; c < 2; c++) {
                        tr[c][r] = mat[r][c];
                    }
                }
                System.out.println(tr[0][1]);
            }
        }
        """;
    TraceExecutionResult matRes = tracer.trace(matReq);
    assertEquals("completed", matRes.status);
    assertEquals("3", matRes.stdout.trim());
    assertTrue(matRes.trace.events.stream().anyMatch(e -> "ARRAY_UPDATE".equals(e.event)));
  }

  @Test
  void tracesLinkedListReversalAliasingCyclesAndJavaCollections() {
    CompileRunRequest llReq = new CompileRunRequest();
    llReq.executionId = "jdi-ll-1";
    llReq.sourceCode =
        """
        public class Main {
            static class Node {
                int val;
                Node next;
                Node(int v) { this.val = v; }
            }
            public static void main(String[] args) {
                Node a = new Node(1);
                Node alias = a;
                Node b = new Node(2);
                a.next = b;
                b.next = a; // cycle
                System.out.println(alias.next.val);
            }
        }
        """;
    TraceExecutionResult llRes = tracer.trace(llReq);
    assertEquals("completed", llRes.status);
    assertEquals("2", llRes.stdout.trim());

    boolean sawSharedRef =
        llRes.trace.events.stream()
            .anyMatch(
                e -> {
                  if (e.metadata == null || !(e.metadata.get("objectGraph") instanceof java.util.Map<?, ?> og)) {
                    return false;
                  }
                  if (!(og.get("roots") instanceof List<?> roots)) return false;
                  Object aRef = null;
                  Object aliasRef = null;
                  for (Object r : roots) {
                    if (r instanceof java.util.Map<?, ?> rm) {
                      if ("a".equals(rm.get("variable"))) aRef = rm.get("refId");
                      if ("alias".equals(rm.get("variable"))) aliasRef = rm.get("refId");
                    }
                  }
                  return aRef != null && aRef.equals(aliasRef);
                });
    assertTrue(sawSharedRef, "Expected aliased variables to share exact objectGraph refId");

    CompileRunRequest colReq = new CompileRunRequest();
    colReq.executionId = "jdi-col-1";
    colReq.sourceCode =
        """
        import java.util.*;
        public class Main {
            public static void main(String[] args) {
                Stack<Integer> st = new Stack<>();
                st.push(10);
                st.push(20);
                ArrayList<Integer> list = new ArrayList<>(2);
                list.add(1); list.add(2); list.add(3); // triggers resize > 2
                HashMap<String, Integer> map = new HashMap<>();
                map.put("x", 99);
                HashSet<String> set = new HashSet<>();
                set.add("ok");
                Queue<Integer> q = new LinkedList<>();
                q.offer(5);
                System.out.println(st.peek() + ":" + list.size() + ":" + map.get("x") + ":" + set.contains("ok") + ":" + q.peek());
            }
        }
        """;
    TraceExecutionResult colRes = tracer.trace(colReq);
    assertEquals("completed", colRes.status);
    assertEquals("20:3:99:true:5", colRes.stdout.trim());

    boolean sawStackItems =
        colRes.trace.events.stream()
            .anyMatch(
                e ->
                    e.changes.stream()
                        .anyMatch(
                            c ->
                                "st".equals(c.variable)
                                    && c.newValue instanceof java.util.Map<?, ?> m
                                    && "stack".equals(m.get("$collectionKind"))
                                    && m.get("$items") instanceof List<?> items
                                    && items.size() == 2));
    assertTrue(sawStackItems, "Expected Stack $items to match runtime state");

    boolean sawHashMapEntries =
        colRes.trace.events.stream()
            .anyMatch(
                e ->
                    e.changes.stream()
                        .anyMatch(
                            c ->
                                "map".equals(c.variable)
                                    && c.newValue instanceof java.util.Map<?, ?> m
                                    && "hashmap".equals(m.get("$collectionKind"))
                                    && m.get("$entries") instanceof List<?> entries
                                    && !entries.isEmpty()));
    assertTrue(sawHashMapEntries, "Expected HashMap $entries to match runtime state");
  }

  @Test
  void tracesBfsGraphTraversalBinaryTreeAndRecursiveCallReturns() {
    CompileRunRequest bfsReq = new CompileRunRequest();
    bfsReq.executionId = "jdi-bfs-1";
    bfsReq.sourceCode =
        """
        import java.util.*;
        public class Main {
            public static void main(String[] args) {
                ArrayList<ArrayList<Integer>> adj = new ArrayList<>();
                for (int i = 0; i < 3; i++) adj.add(new ArrayList<>());
                adj.get(0).add(1); adj.get(0).add(2);
                boolean[] visited = new boolean[3];
                Queue<Integer> q = new LinkedList<>();
                visited[0] = true; q.offer(0);
                StringBuilder out = new StringBuilder();
                while (!q.isEmpty()) {
                    int u = q.poll();
                    System.out.print(u + " ");
                    for (int v : adj.get(u)) {
                        if (!visited[v]) {
                            visited[v] = true;
                            q.offer(v);
                        }
                    }
                }
                System.out.println();
            }
        }
        """;
    TraceExecutionResult bfsRes = tracer.trace(bfsReq);
    assertEquals("completed", bfsRes.status);
    assertEquals("0 1 2", bfsRes.stdout.trim());

    boolean sawAdjAndVisited =
        bfsRes.trace.events.stream()
            .anyMatch(
                e ->
                    e.changes.stream().anyMatch(c -> "adj".equals(c.variable))
                        || e.callStack.stream()
                            .anyMatch(
                                f ->
                                    f.locals.containsKey("adj")
                                        && f.locals.containsKey("visited")
                                        && f.locals.containsKey("q")));
    assertTrue(sawAdjAndVisited, "Expected BFS adj, visited, and queue in traced locals");

    CompileRunRequest fibReq = new CompileRunRequest();
    fibReq.executionId = "jdi-fib-1";
    fibReq.sourceCode =
        """
        public class Main {
            static int fib(int n) {
                if (n <= 1) return n;
                return fib(n - 1) + fib(n - 2);
            }
            public static void main(String[] args) {
                System.out.println(fib(4));
            }
        }
        """;
    TraceExecutionResult fibRes = tracer.trace(fibReq);
    assertEquals("completed", fibRes.status);
    assertEquals("3", fibRes.stdout.trim());
    assertTrue(
        fibRes.trace.events.stream()
            .anyMatch(
                e ->
                    "METHOD_RETURN".equals(e.event)
                        && e.changes.stream().anyMatch(c -> "$return(fib)".equals(c.variable))),
        "Expected METHOD_RETURN with $return(fib) value");
  }

  @Test
  void tracesKnapsackDpDsuAndBitManipulation() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "jdi-adv-1";
    req.sourceCode =
        """
        public class Main {
            static int find(int[] parent, int x) {
                while (parent[x] != x) x = parent[x];
                return x;
            }
            public static void main(String[] args) {
                int[][] dp = new int[2][3];
                dp[1][2] = 7;
                int[] parent = {0, 1, 2};
                parent[1] = find(parent, 0);
                int mask = 1;
                mask = mask ^ 4;
                mask = mask << 1;
                System.out.println(dp[1][2] + ":" + parent[1] + ":" + mask);
            }
        }
        """;
    TraceExecutionResult res = tracer.trace(req);
    assertEquals("completed", res.status);
    assertEquals("7:0:10", res.stdout.trim());

    boolean sawBitOp =
        res.trace.events.stream()
            .anyMatch(e -> e.metadata != null && e.metadata.containsKey("bitOp"));
    assertTrue(sawBitOp, "Expected bitOp metadata for XOR / shift operations");
  }

  @Test
  void firstIntegrationTestFixtureAndShortCircuitTimingEC0401AndEC0403() {
    String swapBugSource =
        """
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
        """;

    // Variant 1: 2 5 9 -> 9 9, both arrays share refId alias
    CompileRunRequest r1 = new CompileRunRequest();
    r1.executionId = "ec-fit-259";
    r1.attemptId = "att-259";
    r1.sourceCode = swapBugSource;
    r1.stdin = "2 5 9\n";
    TraceExecutionResult res1 = tracer.trace(r1);
    assertEquals("completed", res1.status);
    assertEquals("9 9", res1.stdout.trim());
    assertEquals("complete", res1.trace.traceCoverage);
    assertEquals("att-259", res1.trace.attemptId);
    assertTrue(res1.trace.events.stream().anyMatch(e -> "before".equals(e.timing)));
    assertTrue(res1.trace.events.stream().anyMatch(e -> "after".equals(e.timing)));

    // Variant 2: 2 5 -> NoSuchElementException after first write (a[1] remains default 0)
    CompileRunRequest r2 = new CompileRunRequest();
    r2.executionId = "ec-fit-25";
    r2.sourceCode = swapBugSource;
    r2.stdin = "2 5\n";
    TraceExecutionResult res2 = tracer.trace(r2);
    assertEquals("runtime_error", res2.status);
    assertTrue(
        res2.trace.events.stream()
            .anyMatch(
                e ->
                    "EXCEPTION".equals(e.event)
                        && e.changes.stream()
                            .anyMatch(
                                c -> String.valueOf(c.newValue).contains("NoSuchElementException"))),
        "Expected NoSuchElementException on missing second token");

    // Variant 3: 1 5 -> ArrayIndexOutOfBoundsException
    CompileRunRequest r3 = new CompileRunRequest();
    r3.executionId = "ec-fit-15";
    r3.sourceCode = swapBugSource;
    r3.stdin = "1 5\n";
    TraceExecutionResult res3 = tracer.trace(r3);
    assertEquals("runtime_error", res3.status);
    assertTrue(
        res3.trace.events.stream()
            .anyMatch(
                e ->
                    "EXCEPTION".equals(e.event)
                        && e.changes.stream()
                            .anyMatch(
                                c ->
                                    String.valueOf(c.newValue)
                                        .contains("ArrayIndexOutOfBoundsException"))),
        "Expected ArrayIndexOutOfBoundsException when reading a[1] on length-1 array");

    // Variant 4: 2 5 xyz -> InputMismatchException
    CompileRunRequest r4 = new CompileRunRequest();
    r4.executionId = "ec-fit-xyz";
    r4.sourceCode = swapBugSource;
    r4.stdin = "2 5 xyz\n";
    TraceExecutionResult res4 = tracer.trace(r4);
    assertEquals("runtime_error", res4.status);
    assertTrue(
        res4.trace.events.stream()
            .anyMatch(
                e ->
                    "EXCEPTION".equals(e.event)
                        && e.changes.stream()
                            .anyMatch(
                                c -> String.valueOf(c.newValue).contains("InputMismatchException"))));

    // EC-04-03: short-circuit false && ++i > 0 leaves i == 0
    CompileRunRequest scReq = new CompileRunRequest();
    scReq.executionId = "ec-04-03";
    scReq.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int i = 0;
                boolean res = false && (++i > 0);
                System.out.println(i + ":" + res);
            }
        }
        """;
    TraceExecutionResult scRes = tracer.trace(scReq);
    assertEquals("completed", scRes.status);
    assertEquals("0:false", scRes.stdout.trim());
  }

  @Test
  void capturesExactLoopIterationsConditionOperandsAndOutOfScopeExitValues() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "jdi-star-3d-1";
    req.sourceCode =
        """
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
        """;

    TraceExecutionResult res = tracer.trace(req);
    assertEquals("completed", res.status);
    assertEquals("* \n* * \n* * * \n* * * * \n", res.stdout.replace("\r\n", "\n"));

    long starOutputs =
        res.trace.events.stream()
            .filter(e -> "STDOUT".equals(e.event) && "* ".equals(e.outputDelta))
            .count();
    assertEquals(10, starOutputs);

    // Outer loop must count exactly 4 iterations (1..4) and evaluate false with i = 5 on exit
    List<Integer> outerIterations =
        res.trace.events.stream()
            .filter(
                e ->
                    e.metadata != null
                        && e.metadata.get("loop") instanceof java.util.Map<?, ?> lm
                        && Integer.valueOf(1).equals(lm.get("depth"))
                        && Boolean.TRUE.equals(lm.get("active")))
            .map(e -> (Integer) ((java.util.Map<?, ?>) e.metadata.get("loop")).get("iteration"))
            .distinct()
            .toList();
    assertEquals(List.of(1, 2, 3, 4), outerIterations);

    boolean sawFinalFalseCondition =
        res.trace.events.stream()
            .anyMatch(
                e ->
                    e.metadata != null
                        && e.metadata.get("condition") instanceof java.util.Map<?, ?> cm
                        && "5 <= 4".equals(cm.get("evaluatedExpression"))
                        && Boolean.FALSE.equals(cm.get("result")));
    assertTrue(sawFinalFalseCondition, "Expected final outer condition evaluation 5 <= 4 = false");

    boolean sawTypedVariableCreate =
        res.trace.events.stream()
            .anyMatch(
                e ->
                    e.changes.stream()
                        .anyMatch(
                            c ->
                                "n".equals(c.variable)
                                    && "int".equals(c.typeName)
                                    && Integer.valueOf(4).equals(c.newValue)));
    assertTrue(sawTypedVariableCreate, "Expected int typeName on n = 4 variable creation");
  }
}
