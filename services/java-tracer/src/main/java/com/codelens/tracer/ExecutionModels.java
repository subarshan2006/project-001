package com.codelens.tracer;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.List;

public final class ExecutionModels {
  private ExecutionModels() {}

  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class TestCaseInput {
    public String id;
    public String name;
    public String stdin;
    public String expectedOutput;
  }

  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class CompileRunRequest {
    public String executionId;
    public String attemptId;
    public String sourceCode;
    public String stdin;
    public List<TestCaseInput> testCases;
    public Integer timeoutMs;
    public Integer maxMemoryMb;
    public Integer maxSteps;
    public Integer maxObjectDepth;
  }

  public static final class CompileDiagnostic {
    public String file;
    public long line;
    public long column;
    public String kind;
    public String message;

    public CompileDiagnostic(String file, long line, long column, String kind, String message) {
      this.file = file;
      this.line = line;
      this.column = column;
      this.kind = kind;
      this.message = message;
    }
  }

  public static final class TestCaseResult {
    public String id;
    public String name;
    public boolean passed;
    public String stdout;
    public String stderr;
    public int exitCode;
    public long durationMs;
    public String status;

    public TestCaseResult(
        String id,
        String name,
        boolean passed,
        String stdout,
        String stderr,
        int exitCode,
        long durationMs,
        String status) {
      this.id = id;
      this.name = name;
      this.passed = passed;
      this.stdout = stdout;
      this.stderr = stderr;
      this.exitCode = exitCode;
      this.durationMs = durationMs;
      this.status = status;
    }
  }

  public static final class CompileRunResponse {
    public String executionId;
    public String status;
    public List<CompileDiagnostic> compileDiagnostics;
    public String stdout;
    public String stderr;
    public Integer exitCode;
    public Long durationMs;
    public List<TestCaseResult> testCaseResults;
    public String errorMessage;
  }
}
