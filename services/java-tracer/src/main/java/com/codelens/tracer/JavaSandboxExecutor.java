package com.codelens.tracer;

import com.codelens.tracer.ExecutionModels.CompileDiagnostic;
import com.codelens.tracer.ExecutionModels.CompileRunRequest;
import com.codelens.tracer.ExecutionModels.CompileRunResponse;
import com.codelens.tracer.ExecutionModels.TestCaseInput;
import com.codelens.tracer.ExecutionModels.TestCaseResult;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.ToolProvider;

/**
 * Compiles and executes student Java programs inside per-execution isolated temp workspaces
 * with bounded memory, output caps, timeouts, and cancellation tracking.
 */
public final class JavaSandboxExecutor {
  private static final int MAX_OUTPUT_BYTES = 256 * 1024;
  private static final int DEFAULT_TIMEOUT_MS = 3000;
  private static final int MAX_TIMEOUT_MS = 10_000;
  private static final int DEFAULT_MEMORY_MB = 128;
  private static final int MAX_MEMORY_MB = 256;

  private final ConcurrentHashMap<String, Process> activeProcesses = new ConcurrentHashMap<>();
  private final ConcurrentHashMap<String, Boolean> cancelledIds = new ConcurrentHashMap<>();

  public boolean cancel(String executionId) {
    if (executionId == null || executionId.isBlank()) {
      return false;
    }
    cancelledIds.put(executionId, Boolean.TRUE);
    Process process = activeProcesses.get(executionId);
    if (process != null) {
      killProcessTree(process);
      return true;
    }
    return false;
  }

  public CompileRunResponse compileAndRun(CompileRunRequest req) {
    CompileRunResponse response = new CompileRunResponse();
    String executionId =
        req.executionId != null && !req.executionId.isBlank()
            ? req.executionId
            : "exec-" + System.nanoTime();
    response.executionId = executionId;
    response.compileDiagnostics = new ArrayList<>();
    response.testCaseResults = new ArrayList<>();
    response.stdout = "";
    response.stderr = "";

    Optional<String> policyViolation = SecurityPolicyGuard.validateSource(req.sourceCode);
    if (policyViolation.isPresent()) {
      response.status = "runtime_error";
      response.stderr = "SecurityException: " + policyViolation.get();
      response.errorMessage = policyViolation.get();
      response.exitCode = 1;
      response.durationMs = 0L;
      return response;
    }

    int timeoutMs =
        Math.min(
            MAX_TIMEOUT_MS,
            Math.max(250, req.timeoutMs != null ? req.timeoutMs : DEFAULT_TIMEOUT_MS));
    int memoryMb =
        Math.min(
            MAX_MEMORY_MB,
            Math.max(32, req.maxMemoryMb != null ? req.maxMemoryMb : DEFAULT_MEMORY_MB));

    Path execDir = null;
    try {
      execDir = Files.createTempDirectory("codelens-exec-" + sanitizeForFile(executionId) + "-");
      String className = SecurityPolicyGuard.resolveMainClassName(req.sourceCode);
      Path sourceFile = execDir.resolve(className + ".java");
      Files.writeString(sourceFile, req.sourceCode, StandardCharsets.UTF_8);

      List<CompileDiagnostic> diagnostics = compileSource(sourceFile, execDir);
      response.compileDiagnostics = diagnostics;
      boolean hasErrors = diagnostics.stream().anyMatch(d -> "error".equals(d.kind));
      if (hasErrors) {
        response.status = "compile_error";
        response.exitCode = 1;
        response.durationMs = 0L;
        return response;
      }

      if (Boolean.TRUE.equals(cancelledIds.get(executionId))) {
        response.status = "cancelled";
        return response;
      }

      String primaryStdin = req.stdin != null ? req.stdin : "";
      RunOutcome mainOutcome =
          runChildJvm(executionId, execDir, className, primaryStdin, timeoutMs, memoryMb);
      response.stdout = mainOutcome.stdout;
      response.stderr = mainOutcome.stderr;
      response.exitCode = mainOutcome.exitCode;
      response.durationMs = mainOutcome.durationMs;
      response.status = mainOutcome.status;

      if (req.testCases != null && !req.testCases.isEmpty()) {
        List<TestCaseResult> results = new ArrayList<>();
        for (TestCaseInput tc : req.testCases) {
          if (Boolean.TRUE.equals(cancelledIds.get(executionId))) {
            response.status = "cancelled";
            break;
          }
          String tcStdin = tc.stdin != null ? tc.stdin : "";
          RunOutcome tcOutcome =
              runChildJvm(executionId, execDir, className, tcStdin, timeoutMs, memoryMb);
          boolean passed =
              "completed".equals(tcOutcome.status)
                  && normalizeOutput(tcOutcome.stdout)
                      .equals(normalizeOutput(tc.expectedOutput != null ? tc.expectedOutput : ""));
          results.add(
              new TestCaseResult(
                  tc.id,
                  tc.name,
                  passed,
                  tcOutcome.stdout,
                  tcOutcome.stderr,
                  tcOutcome.exitCode,
                  tcOutcome.durationMs,
                  tcOutcome.status));
        }
        response.testCaseResults = results;
      }

      return response;
    } catch (Exception e) {
      response.status = "failed";
      response.errorMessage = e.getMessage();
      return response;
    } finally {
      activeProcesses.remove(executionId);
      cancelledIds.remove(executionId);
      deleteDirectoryRecursively(execDir);
    }
  }

  public static List<CompileDiagnostic> compileSource(Path sourceFile, Path outputDir)
      throws IOException {
    JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
    if (compiler == null) {
      throw new IllegalStateException("System JavaCompiler is unavailable in the active JDK.");
    }

    DiagnosticCollector<JavaFileObject> collector = new DiagnosticCollector<>();
    try (StandardJavaFileManager fileManager =
        compiler.getStandardFileManager(collector, Locale.ROOT, StandardCharsets.UTF_8)) {
      Iterable<? extends JavaFileObject> compilationUnits =
          fileManager.getJavaFileObjectsFromFiles(List.of(sourceFile.toFile()));
      List<String> options =
          List.of("-proc:none", "-g", "-d", outputDir.toAbsolutePath().toString());
      JavaCompiler.CompilationTask task =
          compiler.getTask(null, fileManager, collector, options, null, compilationUnits);
      task.call();
    }

    List<CompileDiagnostic> diagnostics = new ArrayList<>();
    String fileName = sourceFile.getFileName().toString();
    for (Diagnostic<? extends JavaFileObject> d : collector.getDiagnostics()) {
      String kind = d.getKind() == Diagnostic.Kind.ERROR ? "error" : "warning";
      diagnostics.add(
          new CompileDiagnostic(
              fileName, d.getLineNumber(), d.getColumnNumber(), kind, d.getMessage(Locale.ROOT)));
    }
    return diagnostics;
  }

  private RunOutcome runChildJvm(
      String executionId,
      Path execDir,
      String className,
      String stdin,
      int timeoutMs,
      int memoryMb)
      throws IOException, InterruptedException {
    String javaBin = resolveJavaBinary();
    List<String> cmd =
        List.of(
            javaBin,
            "-Xmx" + memoryMb + "m",
            "-Dfile.encoding=UTF-8",
            "-Duser.dir=" + execDir.toAbsolutePath(),
            "-Djava.io.tmpdir=" + execDir.toAbsolutePath(),
            "-Dhttp.proxyHost=127.0.0.1",
            "-Dhttp.proxyPort=0",
            "-Dhttps.proxyHost=127.0.0.1",
            "-Dhttps.proxyPort=0",
            "-DsocksProxyHost=127.0.0.1",
            "-DsocksProxyPort=0",
            "-cp",
            execDir.toAbsolutePath().toString(),
            className);

    ProcessBuilder pb = new ProcessBuilder(cmd);
    pb.directory(execDir.toFile());

    long startNanos = System.nanoTime();
    Process process = pb.start();
    activeProcesses.put(executionId, process);

    try (OutputStream os = process.getOutputStream()) {
      if (!stdin.isEmpty()) {
        os.write(stdin.getBytes(StandardCharsets.UTF_8));
      }
    }

    try (ExecutorService streamPool = Executors.newVirtualThreadPerTaskExecutor()) {
      Future<StreamCapture> stdoutFuture = streamPool.submit(() -> readCapped(process.getInputStream()));
      Future<StreamCapture> stderrFuture = streamPool.submit(() -> readCapped(process.getErrorStream()));

      boolean finished = process.waitFor(timeoutMs, TimeUnit.MILLISECONDS);
      long durationMs = (System.nanoTime() - startNanos) / 1_000_000L;

      if (!finished) {
        killProcessTree(process);
        StreamCapture out = safeGet(stdoutFuture);
        StreamCapture err = safeGet(stderrFuture);
        if (Boolean.TRUE.equals(cancelledIds.get(executionId))) {
          return new RunOutcome("cancelled", out.text(), err.text(), -1, durationMs);
        }
        if (out.truncated() || err.truncated()) {
          return new RunOutcome("output_limit", out.text(), err.text(), -1, durationMs);
        }
        return new RunOutcome(
            "timeout",
            out.text(),
            err.text()
                + (err.text().isEmpty() ? "" : "\n")
                + "Execution timed out after "
                + timeoutMs
                + " ms.",
            -1,
            durationMs);
      }

      if (Boolean.TRUE.equals(cancelledIds.get(executionId))) {
        return new RunOutcome(
            "cancelled",
            safeGet(stdoutFuture).text(),
            safeGet(stderrFuture).text(),
            -1,
            durationMs);
      }

      int exitCode = process.exitValue();
      StreamCapture stdout = safeGet(stdoutFuture);
      StreamCapture stderr = safeGet(stderrFuture);

      if (stdout.truncated() || stderr.truncated()) {
        return new RunOutcome("output_limit", stdout.text(), stderr.text(), exitCode, durationMs);
      }
      if (exitCode == 0) {
        return new RunOutcome("completed", stdout.text(), stderr.text(), 0, durationMs);
      }
      if (stderr.text().contains("OutOfMemoryError")) {
        return new RunOutcome("memory_limit", stdout.text(), stderr.text(), exitCode, durationMs);
      }
      return new RunOutcome("runtime_error", stdout.text(), stderr.text(), exitCode, durationMs);
    } finally {
      activeProcesses.remove(executionId, process);
    }
  }

  public static String resolveJavaBinary() {
    return ProcessHandle.current()
        .info()
        .command()
        .orElse(Path.of(System.getProperty("java.home"), "bin", "java").toString());
  }

  private static StreamCapture readCapped(InputStream stream) throws IOException {
    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
    byte[] chunk = new byte[4096];
    int total = 0;
    boolean truncated = false;
    int read;
    while ((read = stream.read(chunk)) != -1) {
      int allowed = Math.min(read, MAX_OUTPUT_BYTES - total);
      if (allowed > 0) {
        buffer.write(chunk, 0, allowed);
        total += allowed;
      }
      if (read > allowed) {
        truncated = true;
        break;
      }
    }
    String result = buffer.toString(StandardCharsets.UTF_8);
    return new StreamCapture(
        truncated ? result + "\n[output truncated at 256 KB]" : result, truncated);
  }

  private static StreamCapture safeGet(Future<StreamCapture> future) {
    try {
      return future.get(500, TimeUnit.MILLISECONDS);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return new StreamCapture("", false);
    } catch (ExecutionException | java.util.concurrent.TimeoutException e) {
      return new StreamCapture("", false);
    }
  }

  private record StreamCapture(String text, boolean truncated) {}

  public static void killProcessTree(Process process) {
    process.descendants().forEach(ProcessHandle::destroyForcibly);
    process.destroyForcibly();
  }

  public static void deleteDirectoryRecursively(Path dir) {
    if (dir == null || !Files.exists(dir)) return;
    try (var walk = Files.walk(dir)) {
      walk.sorted(Comparator.reverseOrder())
          .forEach(
              path -> {
                try {
                  Files.deleteIfExists(path);
                } catch (IOException ignored) {
                }
              });
    } catch (IOException ignored) {
    }
  }

  private static String normalizeOutput(String text) {
    return text.replace("\r\n", "\n").trim();
  }

  private static String sanitizeForFile(String value) {
    return value.replaceAll("[^A-Za-z0-9_-]", "_");
  }

  private record RunOutcome(
      String status, String stdout, String stderr, int exitCode, long durationMs) {}
}
