package com.codelens.tracer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.codelens.tracer.ExecutionModels.CompileRunRequest;
import com.codelens.tracer.ExecutionModels.CompileRunResponse;
import com.codelens.tracer.ExecutionModels.TestCaseInput;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;

class JavaSandboxExecutorTest {
  private final JavaSandboxExecutor executor = new JavaSandboxExecutor();

  @Test
  void compilesAndRunsValidJavaWithStdinAndTestCases() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "valid-1";
    req.sourceCode =
        """
        import java.util.Scanner;
        public class Main {
            public static void main(String[] args) {
                Scanner sc = new Scanner(System.in);
                int n = sc.nextInt();
                System.out.println(n * 2);
            }
        }
        """;
    req.stdin = "7\n";
    TestCaseInput tc1 = new TestCaseInput();
    tc1.id = "t1";
    tc1.name = "Double 5";
    tc1.stdin = "5\n";
    tc1.expectedOutput = "10";
    req.testCases = List.of(tc1);

    CompileRunResponse res = executor.compileAndRun(req);
    assertEquals("completed", res.status);
    assertEquals("14", res.stdout.trim());
    assertEquals(1, res.testCaseResults.size());
    assertTrue(res.testCaseResults.getFirst().passed);
  }

  @Test
  void returnsDiagnosticsForSyntaxErrors() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "syntax-1";
    req.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int x = "not an int";
            }
        }
        """;

    CompileRunResponse res = executor.compileAndRun(req);
    assertEquals("compile_error", res.status);
    assertFalse(res.compileDiagnostics.isEmpty());
    assertEquals("error", res.compileDiagnostics.getFirst().kind);
  }

  @Test
  void reportsRuntimeExceptions() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "runtime-1";
    req.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                System.out.println(10 / 0);
            }
        }
        """;

    CompileRunResponse res = executor.compileAndRun(req);
    assertEquals("runtime_error", res.status);
    assertTrue(res.stderr.contains("ArithmeticException"));
  }

  @Test
  void terminatesInfiniteLoopsOnTimeout() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "timeout-1";
    req.timeoutMs = 500;
    req.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                while (true) {}
            }
        }
        """;

    CompileRunResponse res = executor.compileAndRun(req);
    assertEquals("timeout", res.status);
  }

  @Test
  void limitsExcessiveMemoryAllocation() {
    CompileRunRequest req = new CompileRunRequest();
    req.executionId = "oom-1";
    req.maxMemoryMb = 32;
    req.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                int[] huge = new int[50_000_000];
                System.out.println(huge.length);
            }
        }
        """;

    CompileRunResponse res = executor.compileAndRun(req);
    assertEquals("memory_limit", res.status);
    assertTrue(res.stderr.contains("OutOfMemoryError"));
  }

  @Test
  void blocksOutboundNetworkingAndExternalFilesystemAccess() {
    CompileRunRequest netReq = new CompileRunRequest();
    netReq.executionId = "net-1";
    netReq.sourceCode =
        """
        import java.net.Socket;
        public class Main {
            public static void main(String[] args) throws Exception {
                new Socket("example.com", 80);
            }
        }
        """;
    CompileRunResponse netRes = executor.compileAndRun(netReq);
    assertEquals("runtime_error", netRes.status);
    assertTrue(netRes.stderr.contains("SecurityException"));

    CompileRunRequest fsReq = new CompileRunRequest();
    fsReq.executionId = "fs-1";
    fsReq.sourceCode =
        """
        import java.nio.file.Path;
        public class Main {
            public static void main(String[] args) {
                Path p = Path.of("/etc/passwd");
                System.out.println(p);
            }
        }
        """;
    CompileRunResponse fsRes = executor.compileAndRun(fsReq);
    assertEquals("runtime_error", fsRes.status);
    assertTrue(fsRes.stderr.contains("SecurityException"));
  }

  @Test
  void isolatesConcurrentExecutions() throws Exception {
    CompletableFuture<CompileRunResponse> f1 =
        CompletableFuture.supplyAsync(
            () -> {
              CompileRunRequest r = new CompileRunRequest();
              r.executionId = "conc-1";
              r.sourceCode =
                  "public class Main { public static void main(String[] a){ System.out.println(\"one\"); } }";
              return executor.compileAndRun(r);
            });
    CompletableFuture<CompileRunResponse> f2 =
        CompletableFuture.supplyAsync(
            () -> {
              CompileRunRequest r = new CompileRunRequest();
              r.executionId = "conc-2";
              r.sourceCode =
                  "public class Main { public static void main(String[] a){ System.out.println(\"two\"); } }";
              return executor.compileAndRun(r);
            });

    assertEquals("one", f1.get().stdout.trim());
    assertEquals("two", f2.get().stdout.trim());
  }

  @Test
  void enforcesOutputLimitAndPreservesUtf8TamilNextLineAndCaughtInputMismatch() {
    // EC-03-05: Continuous output capped cleanly at 256KB with output_limit status
    CompileRunRequest flood = new CompileRunRequest();
    flood.executionId = "ec-03-05";
    flood.timeoutMs = 3000;
    flood.sourceCode =
        """
        public class Main {
            public static void main(String[] args) {
                String line = "0123456789abcdef".repeat(64);
                for (int i = 0; i < 400; i++) {
                    System.out.println(line);
                }
            }
        }
        """;
    CompileRunResponse floodRes = executor.compileAndRun(flood);
    assertEquals("output_limit", floodRes.status);
    assertTrue(floodRes.stdout.contains("[output truncated at 256 KB]"));

    // EC-02-03 + EC-02-04 + EC-02-05: caught InputMismatchException + trailing newline before nextLine + UTF-8 Tamil
    CompileRunRequest ioReq = new CompileRunRequest();
    ioReq.executionId = "ec-02-io";
    ioReq.stdin = "abc\n42\n  தமிழ் மொழி\n";
    ioReq.sourceCode =
        """
        import java.util.*;
        public class Main {
            public static void main(String[] args) {
                Scanner sc = new Scanner(System.in);
                int num = -1;
                try {
                    num = sc.nextInt();
                } catch (InputMismatchException e) {
                    sc.nextLine(); // consume invalid token line
                    num = sc.nextInt();
                }
                String emptyRem = sc.nextLine();
                String tamilLine = sc.nextLine();
                System.out.println(num + "|'" + emptyRem + "'|" + tamilLine);
            }
        }
        """;
    CompileRunResponse ioRes = executor.compileAndRun(ioReq);
    assertEquals("completed", ioRes.status);
    assertEquals("42|''|  தமிழ் மொழி", ioRes.stdout.replace("\r\n", "\n").trim());
  }
}
