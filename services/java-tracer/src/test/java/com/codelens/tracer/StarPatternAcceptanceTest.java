package com.codelens.tracer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.codelens.tracer.ExecutionModels.CompileRunRequest;
import com.codelens.tracer.JdiTraceExecutor.TraceExecutionResult;
import org.junit.jupiter.api.Test;

class StarPatternAcceptanceTest {
  private final JdiTraceExecutor tracer = new JdiTraceExecutor();

  private TraceExecutionResult runStarVariant(String id, int n, String innerOp, String token, boolean withPrintln) {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = id;
    req.sourceCode =
        ("""
        public class Main {
            public static void main(String[] args) {
                int n = %d;
                for (int i = 1; i <= n; i++) {
                    for (int j = 1; j %s i; j++) {
                        System.out.print("%s");
                    }
                    %s
                }
            }
        }
        """)
            .formatted(n, innerOp, token, withPrintln ? "System.out.println();" : "");
    return tracer.trace(req);
  }

  @Test
  void verifiesStarCountsAndCodeMutationsViaRealJdiExecution() {
    // n = 0 produces no stars
    TraceExecutionResult n0 = runStarVariant("acc-n0", 0, "<=", "* ", true);
    assertEquals("completed", n0.status);
    assertEquals("", n0.stdout);

    // n = 1 produces 1 star
    TraceExecutionResult n1 = runStarVariant("acc-n1", 1, "<=", "* ", true);
    assertEquals("completed", n1.status);
    assertEquals("* \n", n1.stdout.replace("\r\n", "\n"));

    // n = 4 produces 10 stars across 4 rows
    TraceExecutionResult n4 = runStarVariant("acc-n4", 4, "<=", "* ", true);
    assertEquals("completed", n4.status);
    assertEquals("* \n* * \n* * * \n* * * * \n", n4.stdout.replace("\r\n", "\n"));

    // n = 5 produces 15 stars across 5 rows
    TraceExecutionResult n5 = runStarVariant("acc-n5", 5, "<=", "* ", true);
    assertEquals("completed", n5.status);
    long n5Stars =
        n5.trace.events.stream()
            .filter(e -> "STDOUT".equals(e.event) && "* ".equals(e.outputDelta))
            .count();
    assertEquals(15, n5Stars);

    // Changing j <= i to j < i changes output faithfully (6 stars across 4 rows)
    TraceExecutionResult strict = runStarVariant("acc-strict", 4, "<", "* ", true);
    assertEquals("completed", strict.status);
    long strictStars =
        strict.trace.events.stream()
            .filter(e -> "STDOUT".equals(e.event) && "* ".equals(e.outputDelta))
            .count();
    assertEquals(6, strictStars);

    // Custom token (#) preserved cleanly
    TraceExecutionResult hashTok = runStarVariant("acc-hash", 3, "<=", "# ", true);
    assertEquals("completed", hashTok.status);
    assertEquals("# \n# # \n# # # \n", hashTok.stdout.replace("\r\n", "\n"));

    // Removing println collapses layout onto a single horizontal row
    TraceExecutionResult noLn = runStarVariant("acc-noln", 4, "<=", "* ", false);
    assertEquals("completed", noLn.status);
    assertFalse(noLn.stdout.contains("\n"));

    // Incorrect condition preserves actual execution instead of auto-repairing
    CompileRunRequest wrongReq = new CompileRunRequest();
    wrongReq.executionId = "acc-wrong";
    wrongReq.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int n = 3;
                for (int i = 1; i <= n; i++) {
                    for (int j = 1; j <= n; j++) {
                        System.out.print("* ");
                    }
                    System.out.println();
                }
            }
        }
        """;
    TraceExecutionResult wrongRes = tracer.trace(wrongReq);
    assertEquals("completed", wrongRes.status);
    assertEquals("* * * \n* * * \n* * * \n", wrongRes.stdout.replace("\r\n", "\n"));

    // Infinite loop respects maxSteps safety cap
    CompileRunRequest infReq = new CompileRunRequest();
    infReq.executionId = "acc-inf";
    infReq.maxSteps = 80;
    infReq.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                while (true) {
                    System.out.print("*");
                }
            }
        }
        """;
    TraceExecutionResult infRes = tracer.trace(infReq);
    assertTrue(infRes.trace.truncated, "Infinite loop must respect trace step limit");
    assertTrue(infRes.trace.events.size() <= 80);
  }
}
