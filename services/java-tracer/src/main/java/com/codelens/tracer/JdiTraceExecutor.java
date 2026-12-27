package com.codelens.tracer;

import com.codelens.tracer.ExecutionModels.CompileDiagnostic;
import com.codelens.tracer.ExecutionModels.CompileRunRequest;
import com.codelens.tracer.SourceAstIndex.ArithmeticMeta;
import com.codelens.tracer.SourceAstIndex.ArrayAccessMeta;
import com.codelens.tracer.SourceAstIndex.BinaryConditionMeta;
import com.codelens.tracer.SourceAstIndex.BitOpMeta;
import com.codelens.tracer.SourceAstIndex.IfMeta;
import com.codelens.tracer.SourceAstIndex.LoopMeta;
import com.codelens.tracer.SourceAstIndex.StringFocusMeta;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.sun.jdi.ArrayReference;
import com.sun.jdi.BooleanValue;
import com.sun.jdi.Bootstrap;
import com.sun.jdi.ByteValue;
import com.sun.jdi.CharValue;
import com.sun.jdi.DoubleValue;
import com.sun.jdi.Field;
import com.sun.jdi.FloatValue;
import com.sun.jdi.IntegerValue;
import com.sun.jdi.LocalVariable;
import com.sun.jdi.Location;
import com.sun.jdi.LongValue;
import com.sun.jdi.ObjectReference;
import com.sun.jdi.ShortValue;
import com.sun.jdi.StackFrame;
import com.sun.jdi.StringReference;
import com.sun.jdi.ThreadReference;
import com.sun.jdi.Value;
import com.sun.jdi.VirtualMachine;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.connect.ListeningConnector;
import com.sun.jdi.event.ClassPrepareEvent;
import com.sun.jdi.event.Event;
import com.sun.jdi.event.EventQueue;
import com.sun.jdi.event.EventSet;
import com.sun.jdi.event.ExceptionEvent;
import com.sun.jdi.event.MethodEntryEvent;
import com.sun.jdi.event.MethodExitEvent;
import com.sun.jdi.event.StepEvent;
import com.sun.jdi.event.VMDeathEvent;
import com.sun.jdi.event.VMDisconnectEvent;
import com.sun.jdi.request.ClassPrepareRequest;
import com.sun.jdi.request.EventRequest;
import com.sun.jdi.request.EventRequestManager;
import com.sun.jdi.request.ExceptionRequest;
import com.sun.jdi.request.MethodEntryRequest;
import com.sun.jdi.request.MethodExitRequest;
import com.sun.jdi.request.StepRequest;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Captures real Java execution traces via JDI (Java Debug Interface) without fabricating state.
 * Combines JDI runtime frames with JavaParser line metadata for branches, loops, arithmetic,
 * and console I/O. Produces normalized events conforming to Universal Trace Schema v1.0.
 */
public final class JdiTraceExecutor {
  private static final int DEFAULT_TIMEOUT_MS = 5000;
  private static final int MAX_TIMEOUT_MS = 10_000;
  private static final int DEFAULT_MEMORY_MB = 128;
  private static final int DEFAULT_MAX_STEPS = 2000;
  private static final int MAX_ALLOWED_STEPS = 5000;
  private static final int DEFAULT_MAX_OBJECT_DEPTH = 3;
  private static final int MAX_ARRAY_ELEMENTS = 100;
  private static final int MAX_OUTPUT_BYTES = 256 * 1024;

  private static final Set<String> SCANNER_READ_METHODS =
      Set.of("nextInt", "nextLong", "nextDouble", "nextFloat", "nextBoolean", "nextLine", "next");

  private static final List<String> EXCLUDED_PREFIXES =
      List.of(
          "java.*",
          "javax.*",
          "jdk.*",
          "sun.*",
          "com.sun.*",
          "org.ietf.*",
          "org.omg.*",
          "org.w3c.*",
          "org.xml.*");

  private final ConcurrentHashMap<String, Process> activeProcesses = new ConcurrentHashMap<>();
  private final ConcurrentHashMap<String, Boolean> cancelledIds = new ConcurrentHashMap<>();

  public boolean cancel(String executionId) {
    if (executionId == null || executionId.isBlank()) return false;
    cancelledIds.put(executionId, Boolean.TRUE);
    Process p = activeProcesses.get(executionId);
    if (p != null) {
      JavaSandboxExecutor.killProcessTree(p);
      return true;
    }
    return false;
  }

  public static final class TraceExecutionResult {
    public String executionId;
    public String status;
    public List<CompileDiagnostic> compileDiagnostics = new ArrayList<>();
    public String stdout = "";
    public String stderr = "";
    public Integer exitCode = 0;
    public Long durationMs = 0L;
    public List<ExecutionModels.TestCaseResult> testCaseResults = new ArrayList<>();
    public TraceDocument trace;
    public String errorMessage;
  }

  @JsonInclude(JsonInclude.Include.NON_NULL)
  public static final class TraceDocument {
    public String schemaVersion = "1.0";
    public String executionId;
    public String attemptId;
    public String language = "java";
    public String sourceHash;
    public String inputHash;
    public String runtimeVersion;
    public String traceCoverage = "complete";
    public int lastContiguousSeq = 0;
    public boolean truncated = false;
    public String truncationReason;
    public List<TraceEvent> events = new ArrayList<>();
  }

  public static final class SourceLocation {
    public String file;
    public int line;

    public SourceLocation(String file, int line) {
      this.file = file;
      this.line = line;
    }
  }

  @JsonInclude(JsonInclude.Include.NON_NULL)
  public static final class VariableChange {
    public String variable;
    public String typeName;
    public Object previousValue;
    public Object newValue;
    public Boolean removed;

    public VariableChange(String variable, Object previousValue, Object newValue) {
      this(variable, null, previousValue, newValue, null);
    }

    public VariableChange(
        String variable, String typeName, Object previousValue, Object newValue, Boolean removed) {
      this.variable = variable;
      this.typeName = typeName;
      this.previousValue = previousValue;
      this.newValue = newValue;
      this.removed = removed;
    }
  }

  public static final class StackFrameSnapshot {
    public String frameId;
    public String methodName;
    public String className;
    public SourceLocation source;
    public Map<String, Object> locals;

    public StackFrameSnapshot(
        String frameId,
        String methodName,
        String className,
        SourceLocation source,
        Map<String, Object> locals) {
      this.frameId = frameId;
      this.methodName = methodName;
      this.className = className;
      this.source = source;
      this.locals = locals;
    }
  }

  @JsonInclude(JsonInclude.Include.NON_NULL)
  public static final class TraceEvent {
    public String schemaVersion = "1.0";
    public String executionId;
    public String attemptId;
    public int step;
    public String event;
    public String timing;
    public SourceLocation source;
    public List<VariableChange> changes = new ArrayList<>();
    public List<StackFrameSnapshot> callStack = new ArrayList<>();
    public String outputDelta = "";
    public String unsupportedReason;
    public Map<String, Object> metadata;
  }

  public TraceExecutionResult trace(CompileRunRequest req) {
    TraceExecutionResult result = new TraceExecutionResult();
    String executionId =
        req.executionId != null && !req.executionId.isBlank()
            ? req.executionId
            : "trace-" + System.nanoTime();
    result.executionId = executionId;

    Optional<String> policyViolation = SecurityPolicyGuard.validateSource(req.sourceCode);
    if (policyViolation.isPresent()) {
      result.status = "runtime_error";
      result.stderr = "SecurityException: " + policyViolation.get();
      result.errorMessage = policyViolation.get();
      result.exitCode = 1;
      return result;
    }

    int timeoutMs =
        Math.min(
            MAX_TIMEOUT_MS,
            Math.max(500, req.timeoutMs != null ? req.timeoutMs : DEFAULT_TIMEOUT_MS));
    int memoryMb =
        Math.min(
            256, Math.max(32, req.maxMemoryMb != null ? req.maxMemoryMb : DEFAULT_MEMORY_MB));
    int maxSteps =
        Math.min(
            MAX_ALLOWED_STEPS,
            Math.max(50, req.maxSteps != null ? req.maxSteps : DEFAULT_MAX_STEPS));
    int maxObjectDepth =
        Math.min(
            5, Math.max(1, req.maxObjectDepth != null ? req.maxObjectDepth : DEFAULT_MAX_OBJECT_DEPTH));

    String sourceHash = sha256Hex(req.sourceCode);
    SourceAstIndex astIndex = SourceAstIndex.parse(req.sourceCode);
    Path execDir = null;
    ListeningConnector listeningConnector = null;
    Map<String, Connector.Argument> listenArgs = null;

    try {
      execDir = Files.createTempDirectory("codelens-trace-" + sanitize(executionId) + "-");
      String mainClassName = SecurityPolicyGuard.resolveMainClassName(req.sourceCode);
      String fileName = mainClassName + ".java";
      Path sourceFile = execDir.resolve(fileName);
      Files.writeString(sourceFile, req.sourceCode, StandardCharsets.UTF_8);

      List<CompileDiagnostic> diagnostics = JavaSandboxExecutor.compileSource(sourceFile, execDir);
      result.compileDiagnostics = diagnostics;
      if (diagnostics.stream().anyMatch(d -> "error".equals(d.kind))) {
        result.status = "compile_error";
        result.exitCode = 1;
        return result;
      }

      Set<String> studentClasses = discoverCompiledClasses(execDir);

      listeningConnector =
          Bootstrap.virtualMachineManager().listeningConnectors().stream()
              .filter(c -> "com.sun.jdi.SocketListen".equals(c.name()))
              .findFirst()
              .orElseThrow(() -> new IllegalStateException("JDI SocketListen connector not found"));

      listenArgs = listeningConnector.defaultArguments();
      listenArgs.get("localAddress").setValue("127.0.0.1");
      listenArgs.get("port").setValue("0");
      String listenAddress = listeningConnector.startListening(listenArgs);
      String port =
          listenAddress.contains(":")
              ? listenAddress.substring(listenAddress.indexOf(':') + 1)
              : listenAddress;

      String javaBin = JavaSandboxExecutor.resolveJavaBinary();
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
              "-agentlib:jdwp=transport=dt_socket,server=n,suspend=y,address=127.0.0.1:" + port,
              "-cp",
              execDir.toAbsolutePath().toString(),
              mainClassName);

      long startNanos = System.nanoTime();
      ProcessBuilder pb = new ProcessBuilder(cmd);
      pb.directory(execDir.toFile());
      Process process = pb.start();
      activeProcesses.put(executionId, process);

      String stdin = req.stdin != null ? req.stdin : "";
      try (OutputStream os = process.getOutputStream()) {
        if (!stdin.isEmpty()) {
          os.write(stdin.getBytes(StandardCharsets.UTF_8));
        }
      }

      IncrementalStreamBuffer stdoutBuf = new IncrementalStreamBuffer();
      IncrementalStreamBuffer stderrBuf = new IncrementalStreamBuffer();

      try (var streamPool = Executors.newVirtualThreadPerTaskExecutor()) {
        Future<?> stdoutFuture = streamPool.submit(() -> pumpStream(process.getInputStream(), stdoutBuf));
        Future<?> stderrFuture = streamPool.submit(() -> pumpStream(process.getErrorStream(), stderrBuf));

        VirtualMachine vm = listeningConnector.accept(listenArgs);
        listeningConnector.stopListening(listenArgs);
        listeningConnector = null;

        TraceSession session =
            new TraceSession(
                executionId,
                req.attemptId,
                fileName,
                sourceHash,
                sha256Hex(stdin),
                studentClasses,
                astIndex,
                maxSteps,
                maxObjectDepth);

        runJdiEventLoop(vm, process, session, startNanos, timeoutMs);

        process.waitFor(1000, TimeUnit.MILLISECONDS);
        stdoutFuture.get(500, TimeUnit.MILLISECONDS);
        stderrFuture.get(500, TimeUnit.MILLISECONDS);

        String fullStdout = stdoutBuf.getAll();
        String fullStderr = stderrBuf.getAll();
        result.stdout = fullStdout;
        result.stderr = fullStderr;
        result.durationMs = (System.nanoTime() - startNanos) / 1_000_000L;

        // If stdout used printf/other uncaptured APIs and JDI PrintStream didn't capture it, attach remaining output
        if (session.jdiStdoutTotal.isEmpty() && !fullStdout.isEmpty() && !session.doc.events.isEmpty()) {
          TraceEvent last = session.doc.events.getLast();
          last.outputDelta = (last.outputDelta != null ? last.outputDelta : "") + fullStdout;
        }

        if (Boolean.TRUE.equals(cancelledIds.get(executionId))) {
          result.status = "cancelled";
          result.exitCode = -1;
        } else if (session.timedOut) {
          result.status = "timeout";
          result.exitCode = -1;
          result.stderr =
              fullStderr
                  + (fullStderr.isEmpty() ? "" : "\n")
                  + "Execution timed out after "
                  + timeoutMs
                  + " ms.";
        } else {
          int exit = process.isAlive() ? 0 : process.exitValue();
          result.exitCode = exit;
          if (fullStderr.contains("OutOfMemoryError")) {
            result.status = "memory_limit";
          } else if (session.uncaughtExceptionSeen || exit != 0) {
            result.status = "runtime_error";
          } else {
            result.status = "completed";
          }
        }
        if (session.doc.truncated) {
          session.doc.traceCoverage = "truncated";
        } else if (session.unsupportedSeen) {
          session.doc.traceCoverage = "unsupported";
        } else if ("failed".equals(result.status) || "cancelled".equals(result.status)) {
          session.doc.traceCoverage = "failed";
        } else {
          session.doc.traceCoverage = "complete";
        }
        session.doc.lastContiguousSeq = session.stepCounter;
        result.trace = session.doc;
      }

      return result;
    } catch (Exception e) {
      result.status = "failed";
      result.errorMessage = e.getMessage();
      return result;
    } finally {
      if (listeningConnector != null && listenArgs != null) {
        try {
          listeningConnector.stopListening(listenArgs);
        } catch (Exception ignored) {
        }
      }
      Process p = activeProcesses.remove(executionId);
      if (p != null && p.isAlive()) {
        JavaSandboxExecutor.killProcessTree(p);
      }
      cancelledIds.remove(executionId);
      JavaSandboxExecutor.deleteDirectoryRecursively(execDir);
    }
  }

  private void runJdiEventLoop(
      VirtualMachine vm,
      Process process,
      TraceSession session,
      long startNanos,
      int timeoutMs) {
    EventRequestManager erm = vm.eventRequestManager();

    ClassPrepareRequest cpr = erm.createClassPrepareRequest();
    for (String ex : EXCLUDED_PREFIXES) {
      cpr.addClassExclusionFilter(ex);
    }
    cpr.setSuspendPolicy(EventRequest.SUSPEND_ALL);
    cpr.enable();

    MethodEntryRequest mer = erm.createMethodEntryRequest();
    for (String ex : EXCLUDED_PREFIXES) {
      mer.addClassExclusionFilter(ex);
    }
    mer.setSuspendPolicy(EventRequest.SUSPEND_ALL);
    mer.enable();

    MethodExitRequest mxr = erm.createMethodExitRequest();
    for (String ex : EXCLUDED_PREFIXES) {
      mxr.addClassExclusionFilter(ex);
    }
    mxr.setSuspendPolicy(EventRequest.SUSPEND_ALL);
    mxr.enable();

    // Dedicated PrintStream request for deterministic character-level stdout capture
    MethodEntryRequest printReq = erm.createMethodEntryRequest();
    printReq.addClassFilter("java.io.PrintStream");
    printReq.setSuspendPolicy(EventRequest.SUSPEND_ALL);
    printReq.enable();

    // Dedicated Scanner request for deterministic stdin read capture
    MethodExitRequest scannerReq = erm.createMethodExitRequest();
    scannerReq.addClassFilter("java.util.Scanner");
    scannerReq.setSuspendPolicy(EventRequest.SUSPEND_ALL);
    scannerReq.enable();

    ExceptionRequest caughtExr = erm.createExceptionRequest(null, true, false);
    for (String ex : EXCLUDED_PREFIXES) {
      caughtExr.addClassExclusionFilter(ex);
    }
    caughtExr.setSuspendPolicy(EventRequest.SUSPEND_ALL);
    caughtExr.enable();

    ExceptionRequest uncaughtExr = erm.createExceptionRequest(null, false, true);
    uncaughtExr.setSuspendPolicy(EventRequest.SUSPEND_ALL);
    uncaughtExr.enable();

    Set<ThreadReference> steppedThreads = new HashSet<>();
    EventQueue queue = vm.eventQueue();
    boolean disconnected = false;

    while (!disconnected) {
      long elapsedMs = (System.nanoTime() - startNanos) / 1_000_000L;
      if (Boolean.TRUE.equals(cancelledIds.get(session.executionId)) || elapsedMs > timeoutMs) {
        if (elapsedMs > timeoutMs) {
          session.timedOut = true;
        }
        JavaSandboxExecutor.killProcessTree(process);
        break;
      }

      if (session.doc.truncated) {
        JavaSandboxExecutor.killProcessTree(process);
        break;
      }

      EventSet eventSet;
      try {
        eventSet = queue.remove(150);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        break;
      } catch (com.sun.jdi.VMDisconnectedException e) {
        break;
      }

      if (eventSet == null) {
        if (!process.isAlive()) break;
        continue;
      }

      try {
        for (Event event : eventSet) {
          if (event instanceof VMDeathEvent || event instanceof VMDisconnectEvent) {
            disconnected = true;
            break;
          }

          if (event instanceof ClassPrepareEvent cpe) {
            String name = cpe.referenceType().name();
            if (session.studentClasses.contains(name) && !session.programStarted) {
              session.programStarted = true;
              session.recordEvent(
                  "PROGRAM_START",
                  new SourceLocation(session.fileName, 1),
                  List.of(),
                  List.of(),
                  "",
                  null,
                  null);
            }
          } else if (event instanceof MethodEntryEvent mee) {
            ThreadReference thread = mee.thread();
            String clsName = mee.location().declaringType().name();

            if ("java.io.PrintStream".equals(clsName) && "main".equals(thread.name())) {
              session.handlePrintStreamEntry(mee);
              continue;
            }

            if (!session.studentClasses.contains(clsName)) {
              continue;
            }
            if (!"main".equals(thread.name())) {
              session.recordUnsupported(
                  mee.location(),
                  "Multi-threaded execution on thread '" + thread.name() + "' is not traced.");
              continue;
            }
            if (steppedThreads.add(thread)) {
              StepRequest sr =
                  erm.createStepRequest(thread, StepRequest.STEP_LINE, StepRequest.STEP_INTO);
              for (String ex : EXCLUDED_PREFIXES) {
                sr.addClassExclusionFilter(ex);
              }
              sr.setSuspendPolicy(EventRequest.SUSPEND_ALL);
              sr.enable();
            }
            session.handleMethodEntry(mee);
          } else if (event instanceof StepEvent se) {
            if (session.studentClasses.contains(se.location().declaringType().name())
                && "main".equals(se.thread().name())) {
              session.handleStep(se);
            }
          } else if (event instanceof MethodExitEvent mxe) {
            String clsName = mxe.location().declaringType().name();
            if ("java.util.Scanner".equals(clsName) && "main".equals(mxe.thread().name())) {
              session.handleScannerExit(mxe);
              continue;
            }
            if (session.studentClasses.contains(clsName) && "main".equals(mxe.thread().name())) {
              session.handleMethodExit(mxe);
            }
          } else if (event instanceof ExceptionEvent exe) {
            Location catchLoc = exe.catchLocation();
            String throwClass = exe.location().declaringType().name();
            if ("main".equals(exe.thread().name())
                && session.programStarted
                && (catchLoc == null
                    || session.studentClasses.contains(throwClass)
                    || session.studentClasses.contains(catchLoc.declaringType().name()))) {
              session.handleException(exe);
            }
          }
        }
      } catch (com.sun.jdi.VMDisconnectedException | com.sun.jdi.IncompatibleThreadStateException ignored) {
        disconnected = true;
      } finally {
        try {
          if (!disconnected) {
            eventSet.resume();
          }
        } catch (com.sun.jdi.VMDisconnectedException ignored) {
          disconnected = true;
        }
      }
    }

    if (!session.doc.truncated
        && !session.timedOut
        && !Boolean.TRUE.equals(cancelledIds.get(session.executionId))) {
      session.recordEvent(
          "PROGRAM_END",
          session.lastLocation != null ? session.lastLocation : new SourceLocation(session.fileName, 1),
          List.of(),
          List.of(),
          "",
          null,
          null);
    }
  }

  private static final class TraceSession {
    final String executionId;
    final String attemptId;
    final String fileName;
    final Set<String> studentClasses;
    final SourceAstIndex astIndex;
    final int maxSteps;
    final int maxObjectDepth;
    final TraceDocument doc = new TraceDocument();

    final Map<String, Map<String, Object>> frameVarHistory = new HashMap<>();
    final Map<String, Map<String, String>> frameVarTypes = new HashMap<>();
    final Map<String, Object> lastTopLocals = new LinkedHashMap<>();
    final Map<String, String> lastTopVarTypes = new LinkedHashMap<>();
    final Map<Long, String> objectRefIds = new HashMap<>();
    final Map<String, Integer> loopIterations = new HashMap<>();
    final Set<String> activeLoopIds = new HashSet<>();
    final StringBuilder jdiStdoutTotal = new StringBuilder();
    int nextObjSeq = 1;
    int stepCounter = 0;
    boolean programStarted = false;
    boolean timedOut = false;
    boolean uncaughtExceptionSeen = false;
    boolean unsupportedSeen = false;
    int lastExecutedLine = 0;
    SourceLocation lastLocation;

    TraceSession(
        String executionId,
        String attemptId,
        String fileName,
        String sourceHash,
        String inputHash,
        Set<String> studentClasses,
        SourceAstIndex astIndex,
        int maxSteps,
        int maxObjectDepth) {
      this.executionId = executionId;
      this.attemptId = attemptId;
      this.fileName = fileName;
      this.studentClasses = studentClasses;
      this.astIndex = astIndex;
      this.maxSteps = maxSteps;
      this.maxObjectDepth = maxObjectDepth;
      this.doc.executionId = executionId;
      this.doc.attemptId = attemptId;
      this.doc.sourceHash = sourceHash;
      this.doc.inputHash = inputHash;
      this.doc.runtimeVersion = System.getProperty("java.version", "java");
    }

    void handlePrintStreamEntry(MethodEntryEvent mee) {
      try {
        String methodName = mee.method().name();
        if (!"print".equals(methodName) && !"println".equals(methodName)) return;

        List<StackFrame> frames = mee.thread().frames();
        if (frames.size() < 2) return;
        StackFrame caller = frames.get(1);
        if (!studentClasses.contains(caller.location().declaringType().name())) return;

        List<Value> args = mee.thread().frame(0).getArgumentValues();
        String text;
        if (args.isEmpty()) {
          text = "println".equals(methodName) ? "\n" : "";
        } else {
          String rendered = renderPrintArg(args.getFirst());
          text = "println".equals(methodName) ? rendered + "\n" : rendered;
        }
        if (text.isEmpty()) return;

        jdiStdoutTotal.append(text);
        List<StackFrameSnapshot> stack = captureCallStack(mee.thread());
        recordEvent("STDOUT", toLocation(caller.location()), List.of(), stack, text, null, null);
      } catch (Exception ignored) {
      }
    }

    void handleScannerExit(MethodExitEvent mxe) {
      try {
        String methodName = mxe.method().name();
        if (!SCANNER_READ_METHODS.contains(methodName)) return;

        List<StackFrame> frames = mxe.thread().frames();
        if (frames.size() < 2) return;
        StackFrame caller = frames.get(1);
        if (!studentClasses.contains(caller.location().declaringType().name())) return;

        Object val = serializeValue(mxe.returnValue(), 0, new HashSet<>());
        List<StackFrameSnapshot> stack = captureCallStack(mxe.thread());
        Map<String, Object> meta = Map.of("stdinRead", Map.of("method", methodName, "value", val != null ? val : ""));
        recordEvent("STDIN_READ", toLocation(caller.location()), List.of(), stack, "", null, meta);
      } catch (Exception ignored) {
      }
    }

    private String renderPrintArg(Value val) {
      if (val == null) return "null";
      if (val instanceof StringReference s) return s.value();
      if (val instanceof CharValue c) return String.valueOf(c.value());
      if (val instanceof IntegerValue v) return String.valueOf(v.value());
      if (val instanceof LongValue v) return String.valueOf(v.value());
      if (val instanceof DoubleValue v) return String.valueOf(v.value());
      if (val instanceof FloatValue v) return String.valueOf(v.value());
      if (val instanceof BooleanValue v) return String.valueOf(v.value());
      if (val instanceof ByteValue v) return String.valueOf(v.value());
      if (val instanceof ShortValue v) return String.valueOf(v.value());
      if (val instanceof ObjectReference obj) {
        if ("java.lang.String".equals(obj.referenceType().name())) {
          return obj.toString();
        }
        return obj.referenceType().name() + "@" + deterministicRefId(obj.uniqueID());
      }
      return val.toString();
    }

    void handleMethodEntry(MethodEntryEvent mee) throws com.sun.jdi.IncompatibleThreadStateException {
      if ("<clinit>".equals(mee.method().name())) return;
      List<StackFrameSnapshot> stack = captureCallStack(mee.thread());
      SourceLocation loc = toLocation(mee.location());
      Map<String, String> topTypes = collectTopFrameTypes(mee.thread());
      List<VariableChange> changes = diffTopFrame(stack, topTypes);
      updateLastTopLocals(stack, topTypes);
      recordEvent("METHOD_CALL", loc, changes, stack, "", null, null);
      lastExecutedLine = loc.line;
    }

    void handleStep(StepEvent se) throws com.sun.jdi.IncompatibleThreadStateException {
      Map<String, Object> preStepLocals = new LinkedHashMap<>(lastTopLocals);
      Map<String, String> preStepTypes = new LinkedHashMap<>(lastTopVarTypes);
      List<StackFrameSnapshot> stack = captureCallStack(se.thread());
      SourceLocation loc = toLocation(se.location());
      Map<String, String> topTypes = collectTopFrameTypes(se.thread());
      List<VariableChange> changes = diffTopFrame(stack, topTypes);
      Map<String, Object> topLocals = stack.isEmpty() ? Map.of() : stack.getFirst().locals;

      Map<String, Object> metadata = new LinkedHashMap<>();
      if (!topTypes.isEmpty()) {
        metadata.put("variableTypes", topTypes);
      }

      // Detect branch decision from previous line if it was an if statement
      IfMeta prevIf = astIndex.getIfAtLine(lastExecutedLine);
      if (prevIf != null) {
        boolean taken = loc.line >= prevIf.thenStart() && loc.line <= prevIf.thenEnd();
        metadata.put("branch", Map.of("condition", prevIf.condition(), "taken", taken));
        Map<String, Object> condEval =
            evaluateConditionMeta(
                "Branch (if)", prevIf.condition(), prevIf.conditionMeta(), taken, preStepLocals, null);
        metadata.put("condition", condEval);
      }

      // Detect accurate loop iteration / condition / exit transitions
      Map<String, Object> primaryLoopMeta = null;
      List<Map<String, Object>> loopEvents = new ArrayList<>();
      Map<String, Object> lastEvaluatedVars = new LinkedHashMap<>();
      for (LoopMeta loop : astIndex.getLoops()) {
        boolean inBody =
            loc.line >= loop.bodyStart()
                && loc.line <= loop.bodyEnd()
                && loc.line != loop.line();
        boolean atHeader = loc.line == loop.line();
        boolean insideOrHeader = inBody || atHeader;
        boolean wasActive = activeLoopIds.contains(loop.loopId());

        if (!wasActive && inBody) {
          // Entered loop body for iteration 1
          loopIterations.put(loop.loopId(), 1);
          activeLoopIds.add(loop.loopId());
          Map<String, Object> loopMap = buildLoopMap(loop, 1, true);
          loopEvents.add(loopMap);
          primaryLoopMeta = loopMap;
          metadata.put(
              "condition",
              evaluateConditionMeta(
                  loopScopeLabel(loop.depth()),
                  loop.condition(),
                  loop.conditionMeta(),
                  true,
                  topLocals,
                  loop.loopId()));
        } else if (wasActive && lastExecutedLine == loop.line() && inBody) {
          // Re-entered body after header update + condition passed
          int nextIter = loopIterations.getOrDefault(loop.loopId(), 0) + 1;
          loopIterations.put(loop.loopId(), nextIter);
          Map<String, Object> loopMap = buildLoopMap(loop, nextIter, true);
          loopEvents.add(loopMap);
          primaryLoopMeta = loopMap;
          metadata.put(
              "condition",
              evaluateConditionMeta(
                  loopScopeLabel(loop.depth()),
                  loop.condition(),
                  loop.conditionMeta(),
                  true,
                  topLocals,
                  loop.loopId()));
        } else if (wasActive && !insideOrHeader) {
          // Exited loop (condition became false)
          activeLoopIds.remove(loop.loopId());
          int currentIter = loopIterations.getOrDefault(loop.loopId(), 0);
          loopIterations.remove(loop.loopId());
          Map<String, Object> loopMap = buildLoopMap(loop, currentIter, false);
          loopEvents.add(loopMap);
          primaryLoopMeta = loopMap;

          Map<String, Object> exitEvalLocals = new LinkedHashMap<>(preStepLocals);
          if (loop.loopVarName() != null
              && lastExecutedLine == loop.line()
              && preStepLocals.containsKey(loop.loopVarName())) {
            Object updatedVal =
                computeDeterministicLoopUpdate(preStepLocals.get(loop.loopVarName()), loop.updateExpr());
            if (updatedVal != null) {
              exitEvalLocals.put(loop.loopVarName(), updatedVal);
              Map<String, Object> lastVarInfo = new LinkedHashMap<>();
              lastVarInfo.put("value", updatedVal);
              if (preStepTypes.containsKey(loop.loopVarName())) {
                lastVarInfo.put("typeName", preStepTypes.get(loop.loopVarName()));
              }
              lastVarInfo.put("line", loop.line());
              lastEvaluatedVars.put(loop.loopVarName(), lastVarInfo);
            }
          }
          metadata.put(
              "condition",
              evaluateConditionMeta(
                  loopScopeLabel(loop.depth()),
                  loop.condition(),
                  loop.conditionMeta(),
                  false,
                  exitEvalLocals,
                  loop.loopId()));
        }
      }

      // Preserve active nested loops snapshot and choose primary transitioning loop metadata
      if (primaryLoopMeta != null) {
        metadata.put("loop", primaryLoopMeta);
      } else if (atHeaderLoop(astIndex.getLoops(), loc.line) != null) {
        LoopMeta headerLoop = atHeaderLoop(astIndex.getLoops(), loc.line);
        int iter = loopIterations.getOrDefault(headerLoop.loopId(), 0);
        if (activeLoopIds.contains(headerLoop.loopId())) {
          metadata.put("loop", buildLoopMap(headerLoop, Math.max(1, iter), true));
        }
      }
      if (!loopEvents.isEmpty()) {
        metadata.put("loopTransitions", loopEvents);
      }
      if (!lastEvaluatedVars.isEmpty()) {
        metadata.put("lastEvaluatedVariables", lastEvaluatedVars);
      }

      // Detect arithmetic change metadata on the previously executed line
      ArithmeticMeta arith = astIndex.getArithmeticAtLine(lastExecutedLine);
      if (arith != null && !changes.isEmpty()) {
        VariableChange matching =
            changes.stream()
                .filter(c -> c.variable.equals(arith.targetVariable()))
                .findFirst()
                .orElse(changes.getFirst());
        Map<String, Object> arithMap = new LinkedHashMap<>();
        arithMap.put("expression", arith.expression());
        arithMap.put("operator", arith.operator());
        if (matching.previousValue != null) {
          arithMap.put("leftOperand", matching.previousValue);
        }
        arithMap.put("result", matching.newValue);
        arithMap.put("targetVariable", matching.variable);
        metadata.put("arithmetic", arithMap);
      }

      // Detect bitwise / shift expressions on previous line
      BitOpMeta bitMeta = astIndex.getBitOpAtLine(lastExecutedLine);
      if (bitMeta != null && !changes.isEmpty()) {
        VariableChange matching =
            changes.stream()
                .filter(c -> c.variable.equals(bitMeta.targetVariable()))
                .findFirst()
                .orElse(changes.getFirst());
        if (matching.newValue instanceof Number) {
          Map<String, Object> bitMap = new LinkedHashMap<>();
          bitMap.put("expression", bitMeta.expression());
          bitMap.put("operator", bitMeta.operator());
          bitMap.put("targetVariable", matching.variable);
          if (matching.previousValue != null) {
            bitMap.put("previousValue", matching.previousValue);
          }
          bitMap.put("newValue", matching.newValue);
          metadata.put("bitOp", bitMap);
        }
      }

      // Detect real 1D/2D array updates by comparing old vs new list elements
      List<Map<String, Object>> arrayUpdates = new ArrayList<>();
      for (VariableChange chg : changes) {
        if (chg.previousValue instanceof List<?> prevList && chg.newValue instanceof List<?> nextList) {
          List<Integer> changedIndices = new ArrayList<>();
          List<List<Integer>> changedCells = new ArrayList<>();
          int len = Math.min(prevList.size(), nextList.size());
          for (int i = 0; i < len; i++) {
            Object pv = prevList.get(i);
            Object nv = nextList.get(i);
            if (pv instanceof List<?> pRow && nv instanceof List<?> nRow) {
              int cols = Math.min(pRow.size(), nRow.size());
              for (int c = 0; c < cols; c++) {
                if (!Objects.deepEquals(pRow.get(c), nRow.get(c))) {
                  changedCells.add(List.of(i, c));
                }
              }
            } else if (!Objects.deepEquals(pv, nv)) {
              changedIndices.add(i);
            }
          }
          if (!changedIndices.isEmpty() || !changedCells.isEmpty()) {
            Map<String, Object> upd = new LinkedHashMap<>();
            upd.put("variable", chg.variable);
            upd.put("changedIndices", changedIndices);
            upd.put("changedCells", changedCells);
            arrayUpdates.add(upd);
          }
        }
      }
      if (!arrayUpdates.isEmpty()) {
        metadata.put("arrayUpdates", arrayUpdates);
      }

      // Resolve AST array accesses against real current frame locals
      List<ArrayAccessMeta> astAccesses = astIndex.getArrayAccessesAtLine(lastExecutedLine);
      if (!astAccesses.isEmpty()) {
        List<Map<String, Object>> resolvedAccesses = new ArrayList<>();
        for (ArrayAccessMeta aa : astAccesses) {
          Integer idx1 = resolveSimpleIntIndex(aa.indexExpr(), topLocals);
          Integer idx2 =
              aa.secondIndexExpr() != null
                  ? resolveSimpleIntIndex(aa.secondIndexExpr(), topLocals)
                  : null;
          if (idx1 != null) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("variable", aa.arrayVariable());
            entry.put("index", idx1);
            if (idx2 != null) {
              entry.put("secondIndex", idx2);
            }
            resolvedAccesses.add(entry);
          }
        }
        if (!resolvedAccesses.isEmpty()) {
          metadata.put("arrayAccesses", resolvedAccesses);
        }
      }

      // Resolve String charAt/substring focus against real locals
      List<StringFocusMeta> strFocuses = astIndex.getStringFocusesAtLine(lastExecutedLine);
      if (!strFocuses.isEmpty()) {
        List<Map<String, Object>> resolvedStrings = new ArrayList<>();
        for (StringFocusMeta sf : strFocuses) {
          List<Integer> resolvedArgs = new ArrayList<>();
          for (String argExpr : sf.argExprs()) {
            Integer v = resolveSimpleIntIndex(argExpr, topLocals);
            if (v != null) resolvedArgs.add(v);
          }
          if (!resolvedArgs.isEmpty()) {
            resolvedStrings.add(
                Map.of(
                    "variable",
                    sf.stringVariable(),
                    "method",
                    sf.method(),
                    "indices",
                    resolvedArgs));
          }
        }
        if (!resolvedStrings.isEmpty()) {
          metadata.put("stringFocuses", resolvedStrings);
        }
      }

      // Collect deduplicated cycle-safe object graph for student objects (linked lists, trees, aliases)
      if (!stack.isEmpty() && !studentClasses.isEmpty()) {
        try {
          Map<String, Object> objGraph = collectObjectGraph(se.thread());
          if (objGraph != null) {
            metadata.put("objectGraph", objGraph);
          }
        } catch (Exception ignored) {
        }
      }

      String evtType;
      if (!arrayUpdates.isEmpty()) {
        evtType = "ARRAY_UPDATE";
      } else if (metadata.containsKey("branch")) {
        evtType = "BRANCH_DECISION";
      } else if (!changes.isEmpty()) {
        evtType =
            changes.stream().allMatch(c -> c.previousValue == null && !Boolean.TRUE.equals(c.removed))
                ? "VARIABLE_CREATE"
                : changes.stream().allMatch(c -> Boolean.TRUE.equals(c.removed))
                    ? "VARIABLE_REMOVE"
                    : "VARIABLE_UPDATE";
      } else if (metadata.containsKey("arrayAccesses")) {
        evtType = "ARRAY_ACCESS";
      } else if (metadata.containsKey("loop")) {
        evtType = "LOOP_ITERATION";
      } else {
        evtType = "LINE_STEP";
      }

      updateLastTopLocals(stack, topTypes);
      recordEvent(
          evtType,
          loc,
          changes,
          stack,
          "",
          null,
          metadata.isEmpty() ? null : metadata);
      lastExecutedLine = loc.line;
    }

    private static LoopMeta atHeaderLoop(List<LoopMeta> loops, int line) {
      LoopMeta best = null;
      for (LoopMeta lm : loops) {
        if (lm.line() == line && (best == null || lm.depth() > best.depth())) {
          best = lm;
        }
      }
      return best;
    }

    private static String loopScopeLabel(int depth) {
      return depth <= 1 ? "Outer loop" : depth == 2 ? "Inner loop" : "Loop (depth " + depth + ")";
    }

    private static Map<String, Object> buildLoopMap(LoopMeta loop, int iteration, boolean active) {
      Map<String, Object> map = new LinkedHashMap<>();
      map.put("loopId", loop.loopId());
      map.put("kind", loop.kind());
      map.put("line", loop.line());
      map.put("depth", loop.depth());
      map.put("condition", loop.condition());
      map.put("iteration", iteration);
      map.put("active", active);
      return map;
    }

    private Map<String, Object> evaluateConditionMeta(
        String scopeLabel,
        String condition,
        BinaryConditionMeta condMeta,
        boolean result,
        Map<String, Object> locals,
        String loopId) {
      Map<String, Object> map = new LinkedHashMap<>();
      map.put("scopeLabel", scopeLabel);
      map.put("expression", condition);
      map.put("result", result);
      if (loopId != null) {
        map.put("loopId", loopId);
      }
      if (condMeta != null) {
        Object leftVal = resolveSimpleOperand(condMeta.leftExpr(), locals);
        Object rightVal = resolveSimpleOperand(condMeta.rightExpr(), locals);
        map.put("operator", condMeta.operator());
        if (leftVal != null) map.put("leftOperand", leftVal);
        if (rightVal != null) map.put("rightOperand", rightVal);
        if (leftVal != null && rightVal != null) {
          map.put("evaluatedExpression", leftVal + " " + condMeta.operator() + " " + rightVal);
        }
      }
      return map;
    }

    private Object resolveSimpleOperand(String expr, Map<String, Object> locals) {
      if (expr == null) return null;
      String t = expr.trim();
      if ("true".equals(t)) return true;
      if ("false".equals(t)) return false;
      if (locals.containsKey(t)) return locals.get(t);
      return resolveSimpleIntIndex(t, locals);
    }

    private static Object computeDeterministicLoopUpdate(Object currentVal, String updateExpr) {
      if (!(currentVal instanceof Number num) || updateExpr == null) return null;
      long v = num.longValue();
      String t = updateExpr.replaceAll("\\s+", "");
      if (t.endsWith("++") || t.startsWith("++")) return v + 1;
      if (t.endsWith("--") || t.startsWith("--")) return v - 1;
      var plusEq = java.util.regex.Pattern.compile("^[A-Za-z_][A-Za-z0-9_]*\\+=(-?\\d+)$").matcher(t);
      if (plusEq.matches()) return v + Long.parseLong(plusEq.group(1));
      var minusEq = java.util.regex.Pattern.compile("^[A-Za-z_][A-Za-z0-9_]*-=(-?\\d+)$").matcher(t);
      if (minusEq.matches()) return v - Long.parseLong(minusEq.group(1));
      return null;
    }

    private void updateLastTopLocals(List<StackFrameSnapshot> stack, Map<String, String> topTypes) {
      lastTopLocals.clear();
      lastTopVarTypes.clear();
      if (!stack.isEmpty()) {
        lastTopLocals.putAll(stack.getFirst().locals);
        lastTopVarTypes.putAll(topTypes);
      }
    }

    void handleMethodExit(MethodExitEvent mxe) throws com.sun.jdi.IncompatibleThreadStateException {
      if ("<clinit>".equals(mxe.method().name())) return;
      List<StackFrameSnapshot> stack = captureCallStack(mxe.thread());
      SourceLocation loc = toLocation(mxe.location());
      List<VariableChange> changes = new ArrayList<>();
      if (mxe.returnValue() != null) {
        changes.add(
            new VariableChange(
                "$return(" + mxe.method().name() + ")",
                null,
                serializeValue(mxe.returnValue(), 0, new HashSet<>())));
      }
      String frameKey = frameHistoryKey(stack.size(), mxe.method().name());
      frameVarHistory.remove(frameKey);
      frameVarTypes.remove(frameKey);
      recordEvent("METHOD_RETURN", loc, changes, stack, "", null, null);
    }

    void handleException(ExceptionEvent exe) throws com.sun.jdi.IncompatibleThreadStateException {
      if (exe.catchLocation() == null) {
        uncaughtExceptionSeen = true;
      }
      List<StackFrameSnapshot> stack = captureCallStack(exe.thread());
      SourceLocation loc =
          studentClasses.contains(exe.location().declaringType().name())
              ? toLocation(exe.location())
              : (!stack.isEmpty() ? stack.getFirst().source : toLocation(exe.location()));
      String exType = exe.exception().referenceType().name();
      String exMsg = extractExceptionMessage(exe.exception());
      List<VariableChange> changes =
          List.of(new VariableChange("$exception", null, exType + (exMsg != null ? ": " + exMsg : "")));
      Map<String, Object> exMeta = new LinkedHashMap<>();
      if (exMsg != null) {
        var m =
            java.util.regex.Pattern.compile("Index\\s+(-?\\d+)\\s+out of bounds for length\\s+(\\d+)")
                .matcher(exMsg);
        if (m.find()) {
          exMeta.put("arrayIndex", Integer.parseInt(m.group(1)));
          exMeta.put("arrayLength", Integer.parseInt(m.group(2)));
        }
      }
      recordEvent("EXCEPTION", loc, changes, stack, "", null, exMeta.isEmpty() ? null : exMeta);
    }

    void recordUnsupported(Location loc, String reason) {
      unsupportedSeen = true;
      recordEvent("UNSUPPORTED_OPERATION", toLocation(loc), List.of(), List.of(), "", reason, null);
    }

    private static String inferTiming(String eventType) {
      return switch (eventType) {
        case "LINE_STEP", "METHOD_CALL" -> "before";
        case "PROGRAM_START", "PROGRAM_END", "UNSUPPORTED_OPERATION" -> "snapshot";
        default -> "after";
      };
    }

    void recordEvent(
        String eventType,
        SourceLocation loc,
        List<VariableChange> changes,
        List<StackFrameSnapshot> callStack,
        String outputDelta,
        String unsupportedReason,
        Map<String, Object> metadata) {
      if (stepCounter >= maxSteps) {
        doc.truncated = true;
        doc.traceCoverage = "truncated";
        doc.truncationReason = "Maximum trace step limit (" + maxSteps + ") reached";
        return;
      }

      stepCounter++;
      lastLocation = loc;

      TraceEvent te = new TraceEvent();
      te.executionId = executionId;
      te.attemptId = attemptId;
      te.step = stepCounter;
      te.event = eventType;
      te.timing = inferTiming(eventType);
      te.source = loc;
      te.changes = changes;
      te.callStack = callStack;
      te.outputDelta = outputDelta != null ? outputDelta : "";
      te.unsupportedReason = unsupportedReason;
      te.metadata = metadata;
      doc.events.add(te);
    }

    private List<StackFrameSnapshot> captureCallStack(ThreadReference thread)
        throws com.sun.jdi.IncompatibleThreadStateException {
      List<StackFrame> jdiFrames = thread.frames();
      List<StackFrameSnapshot> snapshots = new ArrayList<>();
      int total = jdiFrames.size();
      for (int i = 0; i < total; i++) {
        StackFrame f = jdiFrames.get(i);
        Location loc = f.location();
        String cls = loc.declaringType().name();
        if (!studentClasses.contains(cls)) continue;
        Map<String, Object> locals = readFrameLocals(f);
        String frameId = "f-" + (total - i) + "-" + loc.method().name();
        snapshots.add(
            new StackFrameSnapshot(frameId, loc.method().name(), cls, toLocation(loc), locals));
      }
      return snapshots;
    }

    private Map<String, Object> readFrameLocals(StackFrame frame) {
      Map<String, Object> map = new LinkedHashMap<>();
      try {
        List<LocalVariable> visible = frame.visibleVariables();
        Map<LocalVariable, Value> values = frame.getValues(visible);
        for (LocalVariable lv : visible) {
          Value val = values.get(lv);
          map.put(lv.name(), serializeValue(val, 0, new HashSet<>()));
        }
      } catch (Exception ignored) {
      }
      return map;
    }

    private Map<String, String> collectTopFrameTypes(ThreadReference thread) {
      Map<String, String> types = new LinkedHashMap<>();
      try {
        if (thread.frameCount() == 0) return types;
        StackFrame top = thread.frame(0);
        if (!studentClasses.contains(top.location().declaringType().name())) return types;
        for (LocalVariable lv : top.visibleVariables()) {
          String rawType = lv.typeName();
          if (rawType.startsWith("java.lang.")) {
            rawType = rawType.substring("java.lang.".length());
          }
          types.put(lv.name(), rawType);
        }
      } catch (Exception ignored) {
      }
      return types;
    }

    private List<VariableChange> diffTopFrame(
        List<StackFrameSnapshot> stack, Map<String, String> currTypes) {
      if (stack.isEmpty()) return List.of();
      StackFrameSnapshot top = stack.getFirst();
      String key = frameHistoryKey(stack.size(), top.methodName);
      Map<String, Object> prev = frameVarHistory.getOrDefault(key, Map.of());
      Map<String, String> prevTypes = frameVarTypes.getOrDefault(key, Map.of());
      Map<String, Object> curr = top.locals;

      List<VariableChange> changes = new ArrayList<>();
      for (Map.Entry<String, Object> entry : curr.entrySet()) {
        String name = entry.getKey();
        Object newVal = entry.getValue();
        String typeName = currTypes.getOrDefault(name, prevTypes.get(name));
        if (!prev.containsKey(name)) {
          changes.add(new VariableChange(name, typeName, null, newVal, null));
        } else if (!Objects.deepEquals(prev.get(name), newVal)) {
          changes.add(new VariableChange(name, typeName, prev.get(name), newVal, null));
        }
      }
      for (Map.Entry<String, Object> entry : prev.entrySet()) {
        if (!curr.containsKey(entry.getKey())) {
          String typeName = prevTypes.get(entry.getKey());
          changes.add(
              new VariableChange(entry.getKey(), typeName, entry.getValue(), null, Boolean.TRUE));
        }
      }

      frameVarHistory.put(key, new LinkedHashMap<>(curr));
      frameVarTypes.put(key, new LinkedHashMap<>(currTypes));
      return changes;
    }

    private String frameHistoryKey(int depth, String methodName) {
      return depth + ":" + methodName;
    }

    private Integer resolveSimpleIntIndex(String expr, Map<String, Object> locals) {
      if (expr == null) return null;
      String trimmed = expr.trim();
      if (trimmed.matches("-?\\d+")) {
        try {
          return Integer.parseInt(trimmed);
        } catch (NumberFormatException ignored) {
          return null;
        }
      }
      Object direct = locals.get(trimmed);
      if (direct instanceof Number n) {
        return n.intValue();
      }
      // Support simple +/- 1 offsets like j + 1 or right - 1
      java.util.regex.Matcher m =
          java.util.regex.Pattern.compile("^([A-Za-z_][A-Za-z0-9_]*)\\s*([+-])\\s*(\\d+)$")
              .matcher(trimmed);
      if (m.matches()) {
        Object base = locals.get(m.group(1));
        if (base instanceof Number n) {
          int offset = Integer.parseInt(m.group(3));
          return "+".equals(m.group(2)) ? n.intValue() + offset : n.intValue() - offset;
        }
      }
      return null;
    }

    private Map<String, Object> collectObjectGraph(ThreadReference thread)
        throws com.sun.jdi.IncompatibleThreadStateException {
      if (thread.frameCount() == 0) return null;
      StackFrame top = thread.frame(0);
      if (!studentClasses.contains(top.location().declaringType().name())) return null;

      Map<String, Object> nodes = new LinkedHashMap<>();
      List<Map<String, Object>> roots = new ArrayList<>();
      java.util.ArrayDeque<ObjectReference> queue = new java.util.ArrayDeque<>();
      Set<Long> seen = new HashSet<>();

      try {
        List<LocalVariable> visible = top.visibleVariables();
        Map<LocalVariable, Value> values = top.getValues(visible);
        for (LocalVariable lv : visible) {
          Value v = values.get(lv);
          if (v instanceof ObjectReference obj && studentClasses.contains(obj.referenceType().name())) {
            String refId = deterministicRefId(obj.uniqueID());
            roots.add(Map.of("variable", lv.name(), "refId", refId));
            if (seen.add(obj.uniqueID())) {
              queue.add(obj);
            }
          }
        }
      } catch (Exception ignored) {
        return null;
      }

      if (roots.isEmpty()) return null;

      int maxNodes = 64;
      while (!queue.isEmpty() && nodes.size() < maxNodes) {
        ObjectReference obj = queue.poll();
        String refId = deterministicRefId(obj.uniqueID());
        String typeName = obj.referenceType().name();
        Map<String, Object> fieldsOut = new LinkedHashMap<>();

        for (Field f : obj.referenceType().allFields()) {
          if (f.isStatic()) continue;
          Value fv = obj.getValue(f);
          if (fv == null) {
            fieldsOut.put(f.name(), null);
          } else if (fv instanceof ObjectReference child && studentClasses.contains(child.referenceType().name())) {
            String childRefId = deterministicRefId(child.uniqueID());
            fieldsOut.put(
                f.name(), Map.of("refId", childRefId, "typeName", child.referenceType().name()));
            if (seen.add(child.uniqueID()) && seen.size() <= maxNodes) {
              queue.add(child);
            }
          } else if (fv instanceof ArrayReference arrRef) {
            int limit = Math.min(arrRef.length(), 32);
            List<Object> arrOut = new ArrayList<>(limit);
            for (int ai = 0; ai < limit; ai++) {
              Value elem = arrRef.getValue(ai);
              if (elem instanceof ObjectReference elemObj
                  && studentClasses.contains(elemObj.referenceType().name())) {
                String cRefId = deterministicRefId(elemObj.uniqueID());
                arrOut.add(Map.of("refId", cRefId, "typeName", elemObj.referenceType().name()));
                if (seen.add(elemObj.uniqueID()) && seen.size() <= maxNodes) {
                  queue.add(elemObj);
                }
              } else {
                arrOut.add(serializeValue(elem, 1, new HashSet<>()));
              }
            }
            fieldsOut.put(f.name(), arrOut);
          } else {
            fieldsOut.put(f.name(), serializeValue(fv, 1, new HashSet<>()));
          }
        }

        Map<String, Object> nodeEntry = new LinkedHashMap<>();
        nodeEntry.put("refId", refId);
        nodeEntry.put("typeName", typeName);
        nodeEntry.put("fields", fieldsOut);
        nodes.put(refId, nodeEntry);
      }

      Map<String, Object> graph = new LinkedHashMap<>();
      graph.put("nodes", nodes);
      graph.put("roots", roots);
      return graph;
    }

    private Object serializeValue(Value val, int depth, Set<Long> visitedObjIds) {
      if (val == null) return null;
      if (val instanceof IntegerValue v) return v.value();
      if (val instanceof LongValue v) return v.value();
      if (val instanceof DoubleValue v) {
        double d = v.value();
        return Double.isFinite(d) ? d : String.valueOf(d);
      }
      if (val instanceof FloatValue v) {
        float f = v.value();
        return Float.isFinite(f) ? (double) f : String.valueOf(f);
      }
      if (val instanceof BooleanValue v) return v.value();
      if (val instanceof ByteValue v) return (int) v.value();
      if (val instanceof ShortValue v) return (int) v.value();
      if (val instanceof CharValue v) return String.valueOf(v.value());
      if (val instanceof StringReference s) return s.value();

      if (val instanceof ArrayReference arr) {
        if (depth >= maxObjectDepth) {
          Map<String, Object> ref = new LinkedHashMap<>();
          ref.put("refId", deterministicRefId(arr.uniqueID()));
          ref.put("typeName", arr.referenceType().name());
          ref.put("preview", "[length=" + arr.length() + ", max depth]");
          return ref;
        }
        int count = Math.min(arr.length(), MAX_ARRAY_ELEMENTS);
        List<Object> items = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
          items.add(serializeValue(arr.getValue(i), depth + 1, visitedObjIds));
        }
        return items;
      }

      if (val instanceof ObjectReference obj) {
        String refId = deterministicRefId(obj.uniqueID());
        String typeName = obj.referenceType().name();

        // Unwrap boxed JDK primitives cleanly
        Object unboxed = tryUnboxPrimitiveWrapper(obj, typeName);
        if (unboxed != null) {
          return unboxed;
        }

        // Inspect standard Java Collections safely via backing JDI fields
        Map<String, Object> collectionView =
            trySerializeCollection(obj, refId, typeName, depth, visitedObjIds);
        if (collectionView != null) {
          return collectionView;
        }

        if (!studentClasses.contains(typeName)) {
          Map<String, Object> summary = new LinkedHashMap<>();
          summary.put("refId", refId);
          summary.put("typeName", typeName);
          return summary;
        }

        if (depth >= maxObjectDepth || !visitedObjIds.add(obj.uniqueID())) {
          Map<String, Object> cycleRef = new LinkedHashMap<>();
          cycleRef.put("refId", refId);
          cycleRef.put("typeName", typeName);
          cycleRef.put("preview", depth >= maxObjectDepth ? "[max depth]" : "[cyclic ref]");
          return cycleRef;
        }

        Map<String, Object> fieldsMap = new LinkedHashMap<>();
        fieldsMap.put("$refId", refId);
        fieldsMap.put("$type", typeName);
        for (Field field : obj.referenceType().allFields()) {
          if (field.isStatic()) continue;
          fieldsMap.put(
              field.name(), serializeValue(obj.getValue(field), depth + 1, visitedObjIds));
        }
        visitedObjIds.remove(obj.uniqueID());
        return fieldsMap;
      }

      return val.toString();
    }

    private Object tryUnboxPrimitiveWrapper(ObjectReference obj, String typeName) {
      if (!typeName.equals("java.lang.Integer")
          && !typeName.equals("java.lang.Long")
          && !typeName.equals("java.lang.Double")
          && !typeName.equals("java.lang.Float")
          && !typeName.equals("java.lang.Boolean")
          && !typeName.equals("java.lang.Character")
          && !typeName.equals("java.lang.Byte")
          && !typeName.equals("java.lang.Short")) {
        return null;
      }
      try {
        Field vf = obj.referenceType().fieldByName("value");
        if (vf != null) {
          return serializeValue(obj.getValue(vf), 1, new HashSet<>());
        }
      } catch (Exception ignored) {
      }
      return null;
    }

    private Map<String, Object> trySerializeCollection(
        ObjectReference obj,
        String refId,
        String typeName,
        int depth,
        Set<Long> visitedObjIds) {
      if (depth >= maxObjectDepth) return null;
      try {
        if ("java.util.ArrayList".equals(typeName)) {
          Field sizeField = obj.referenceType().fieldByName("size");
          Field dataField = obj.referenceType().fieldByName("elementData");
          if (sizeField != null && dataField != null) {
            int sz = ((IntegerValue) obj.getValue(sizeField)).value();
            Value dataVal = obj.getValue(dataField);
            List<Object> items = new ArrayList<>();
            int cap = 0;
            if (dataVal instanceof ArrayReference arr) {
              cap = arr.length();
              int limit = Math.min(sz, Math.min(arr.length(), MAX_ARRAY_ELEMENTS));
              for (int i = 0; i < limit; i++) {
                items.add(serializeValue(arr.getValue(i), depth + 1, visitedObjIds));
              }
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("refId", refId);
            m.put("typeName", typeName);
            m.put("$collectionKind", "arraylist");
            m.put("$capacity", cap);
            m.put("$items", items);
            return m;
          }
        }

        if ("java.util.Stack".equals(typeName) || "java.util.Vector".equals(typeName)) {
          Field countField = obj.referenceType().fieldByName("elementCount");
          Field dataField = obj.referenceType().fieldByName("elementData");
          if (countField != null && dataField != null) {
            int sz = ((IntegerValue) obj.getValue(countField)).value();
            Value dataVal = obj.getValue(dataField);
            List<Object> items = new ArrayList<>();
            int cap = 0;
            if (dataVal instanceof ArrayReference arr) {
              cap = arr.length();
              int limit = Math.min(sz, Math.min(arr.length(), MAX_ARRAY_ELEMENTS));
              for (int i = 0; i < limit; i++) {
                items.add(serializeValue(arr.getValue(i), depth + 1, visitedObjIds));
              }
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("refId", refId);
            m.put("typeName", typeName);
            m.put("$collectionKind", "java.util.Stack".equals(typeName) ? "stack" : "arraylist");
            m.put("$capacity", cap);
            m.put("$items", items);
            return m;
          }
        }

        if ("java.util.PriorityQueue".equals(typeName)) {
          Field sizeField = obj.referenceType().fieldByName("size");
          Field queueField = obj.referenceType().fieldByName("queue");
          if (sizeField != null && queueField != null) {
            int sz = ((IntegerValue) obj.getValue(sizeField)).value();
            Value qVal = obj.getValue(queueField);
            List<Object> items = new ArrayList<>();
            if (qVal instanceof ArrayReference arr) {
              int limit = Math.min(sz, Math.min(arr.length(), MAX_ARRAY_ELEMENTS));
              for (int i = 0; i < limit; i++) {
                items.add(serializeValue(arr.getValue(i), depth + 1, visitedObjIds));
              }
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("refId", refId);
            m.put("typeName", typeName);
            m.put("$collectionKind", "heap");
            m.put("$items", items);
            return m;
          }
        }

        if ("java.util.ArrayDeque".equals(typeName)) {
          Field elemField = obj.referenceType().fieldByName("elements");
          Field headField = obj.referenceType().fieldByName("head");
          Field tailField = obj.referenceType().fieldByName("tail");
          if (elemField != null && headField != null && tailField != null) {
            Value eVal = obj.getValue(elemField);
            int head = ((IntegerValue) obj.getValue(headField)).value();
            int tail = ((IntegerValue) obj.getValue(tailField)).value();
            List<Object> items = new ArrayList<>();
            int cap = 0;
            if (eVal instanceof ArrayReference arr && arr.length() > 0) {
              cap = arr.length();
              int idx = head;
              while (idx != tail && items.size() < MAX_ARRAY_ELEMENTS) {
                items.add(serializeValue(arr.getValue(idx), depth + 1, visitedObjIds));
                idx = (idx + 1) % cap;
              }
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("refId", refId);
            m.put("typeName", typeName);
            m.put("$collectionKind", "deque");
            m.put("$capacity", cap);
            m.put("$items", items);
            return m;
          }
        }

        if ("java.util.LinkedList".equals(typeName)) {
          Field firstField = obj.referenceType().fieldByName("first");
          List<Object> items = new ArrayList<>();
          if (firstField != null) {
            Value curVal = obj.getValue(firstField);
            Set<Long> visitedNodes = new HashSet<>();
            while (curVal instanceof ObjectReference nodeRef
                && visitedNodes.add(nodeRef.uniqueID())
                && items.size() < MAX_ARRAY_ELEMENTS) {
              Field itemField = nodeRef.referenceType().fieldByName("item");
              Field nextField = nodeRef.referenceType().fieldByName("next");
              items.add(
                  itemField != null
                      ? serializeValue(nodeRef.getValue(itemField), depth + 1, visitedObjIds)
                      : null);
              curVal = nextField != null ? nodeRef.getValue(nextField) : null;
            }
          }
          Map<String, Object> m = new LinkedHashMap<>();
          m.put("refId", refId);
          m.put("typeName", typeName);
          m.put("$collectionKind", "queue");
          m.put("$items", items);
          return m;
        }

        if ("java.util.HashMap".equals(typeName) || "java.util.LinkedHashMap".equals(typeName)) {
          List<Map<String, Object>> entries = extractHashMapEntries(obj, depth, visitedObjIds);
          int buckets = extractHashMapBucketCount(obj);
          Map<String, Object> m = new LinkedHashMap<>();
          m.put("refId", refId);
          m.put("typeName", typeName);
          m.put("$collectionKind", "hashmap");
          m.put("$bucketCount", buckets);
          m.put("$entries", entries);
          return m;
        }

        if ("java.util.HashSet".equals(typeName) || "java.util.LinkedHashSet".equals(typeName)) {
          Field mapField = obj.referenceType().fieldByName("map");
          List<Object> items = new ArrayList<>();
          if (mapField != null && obj.getValue(mapField) instanceof ObjectReference mapRef) {
            for (Map<String, Object> e : extractHashMapEntries(mapRef, depth, visitedObjIds)) {
              items.add(e.get("key"));
            }
          }
          Map<String, Object> m = new LinkedHashMap<>();
          m.put("refId", refId);
          m.put("typeName", typeName);
          m.put("$collectionKind", "hashset");
          m.put("$items", items);
          return m;
        }
      } catch (Exception ignored) {
      }
      return null;
    }

    private int extractHashMapBucketCount(ObjectReference mapObj) {
      Field tableField = mapObj.referenceType().fieldByName("table");
      if (tableField != null && mapObj.getValue(tableField) instanceof ArrayReference arr) {
        return arr.length();
      }
      return 0;
    }

    private List<Map<String, Object>> extractHashMapEntries(
        ObjectReference mapObj, int depth, Set<Long> visitedObjIds) {
      List<Map<String, Object>> entries = new ArrayList<>();
      Field tableField = mapObj.referenceType().fieldByName("table");
      if (tableField == null) return entries;
      Value tableVal = mapObj.getValue(tableField);
      if (!(tableVal instanceof ArrayReference buckets)) return entries;

      for (int i = 0; i < buckets.length() && entries.size() < MAX_ARRAY_ELEMENTS; i++) {
        Value nodeVal = buckets.getValue(i);
        Set<Long> visitedChain = new HashSet<>();
        while (nodeVal instanceof ObjectReference nodeRef
            && visitedChain.add(nodeRef.uniqueID())
            && entries.size() < MAX_ARRAY_ELEMENTS) {
          Field keyField = nodeRef.referenceType().fieldByName("key");
          Field valField = nodeRef.referenceType().fieldByName("value");
          Field nextField = nodeRef.referenceType().fieldByName("next");
          Object k =
              keyField != null
                  ? serializeValue(nodeRef.getValue(keyField), depth + 1, visitedObjIds)
                  : null;
          Object v =
              valField != null
                  ? serializeValue(nodeRef.getValue(valField), depth + 1, visitedObjIds)
                  : null;
          Map<String, Object> entry = new LinkedHashMap<>();
          entry.put("key", k);
          entry.put("value", v);
          entries.add(entry);
          nodeVal = nextField != null ? nodeRef.getValue(nextField) : null;
        }
      }
      return entries;
    }

    private String deterministicRefId(long uniqueId) {
      return objectRefIds.computeIfAbsent(uniqueId, k -> "obj_" + (nextObjSeq++));
    }

    private SourceLocation toLocation(Location loc) {
      int line = Math.max(0, loc.lineNumber());
      String name = fileName;
      try {
        name = loc.sourceName();
      } catch (Exception ignored) {
      }
      return new SourceLocation(name, line);
    }

    private String extractExceptionMessage(ObjectReference ex) {
      try {
        Field detailMsg = ex.referenceType().fieldByName("detailMessage");
        if (detailMsg != null) {
          Value v = ex.getValue(detailMsg);
          if (v instanceof StringReference sr) {
            return sr.value();
          }
        }
      } catch (Exception ignored) {
      }
      return null;
    }
  }

  private static final class IncrementalStreamBuffer {
    private final ByteArrayOutputStream all = new ByteArrayOutputStream();
    private int totalBytes = 0;

    synchronized void append(byte[] data, int len) {
      int allowed = Math.min(len, MAX_OUTPUT_BYTES - totalBytes);
      if (allowed > 0) {
        all.write(data, 0, allowed);
        totalBytes += allowed;
      }
    }

    synchronized String getAll() {
      return all.toString(StandardCharsets.UTF_8);
    }
  }

  private static void pumpStream(InputStream in, IncrementalStreamBuffer buf) {
    byte[] chunk = new byte[1024];
    int read;
    try {
      while ((read = in.read(chunk)) != -1) {
        buf.append(chunk, read);
      }
    } catch (IOException ignored) {
    }
  }

  private static Set<String> discoverCompiledClasses(Path execDir) throws IOException {
    Set<String> classes = new HashSet<>();
    try (var stream = Files.list(execDir)) {
      stream
          .filter(p -> p.getFileName().toString().endsWith(".class"))
          .forEach(
              p -> {
                String name = p.getFileName().toString();
                classes.add(name.substring(0, name.length() - ".class".length()));
              });
    }
    return classes;
  }

  private static String sha256Hex(String input) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
      StringBuilder sb = new StringBuilder();
      for (byte b : digest) {
        sb.append(String.format("%02x", b));
      }
      return sb.toString();
    } catch (Exception e) {
      return "";
    }
  }

  private static String sanitize(String s) {
    return s.replaceAll("[^A-Za-z0-9_-]", "_");
  }
}
