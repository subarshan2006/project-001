package com.codelens.tracer;

import com.codelens.tracer.ExecutionModels.CompileRunRequest;
import com.codelens.tracer.ExecutionModels.CompileRunResponse;
import com.codelens.tracer.JdiTraceExecutor.TraceExecutionResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.Executors;

/**
 * Standalone Java Tracer HTTP service entrypoint.
 * Supports /health, /compile-run (Sprint 4), /trace (Sprint 5 JDI), and /cancel/:id.
 */
public final class JavaTracerServer {
  private final HttpServer server;
  private final ObjectMapper mapper = new ObjectMapper();
  private final JavaSandboxExecutor executor = new JavaSandboxExecutor();
  private final JdiTraceExecutor traceExecutor = new JdiTraceExecutor();

  public JavaTracerServer(int port) throws IOException {
    this.server = HttpServer.create(new InetSocketAddress(port), 0);
    this.server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
    this.server.createContext("/health", this::handleHealth);
    this.server.createContext("/compile-run", this::handleCompileRun);
    this.server.createContext("/trace", this::handleTrace);
    this.server.createContext("/partial-recover", this::handlePartialRecover);
    this.server.createContext("/cancel/", this::handleCancel);
    this.server.createContext("/", this::handleNotFound);
  }

  public void start() {
    this.server.start();
  }

  public void stop(int delaySeconds) {
    this.server.stop(delaySeconds);
  }

  public int getPort() {
    return this.server.getAddress().getPort();
  }

  private void handleHealth(HttpExchange exchange) throws IOException {
    if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
      sendJson(exchange, 405, "{\"error\":\"Method Not Allowed\"}");
      return;
    }

    String javaVersion = escapeJson(System.getProperty("java.version", "unknown"));
    String timestamp = escapeJson(Instant.now().toString());
    String payload =
        String.format(
            "{\"status\":\"ok\",\"service\":\"java-tracer\",\"version\":\"0.3.0\","
                + "\"javaVersion\":\"%s\",\"timestamp\":\"%s\","
                + "\"capabilities\":{\"compiler\":true,\"jdiTracing\":true}}",
            javaVersion, timestamp);
    sendJson(exchange, 200, payload);
  }

  private void handleCompileRun(HttpExchange exchange) throws IOException {
    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
      sendJson(exchange, 405, "{\"error\":\"Method Not Allowed\"}");
      return;
    }

    try (InputStream body = exchange.getRequestBody()) {
      CompileRunRequest req = mapper.readValue(body, CompileRunRequest.class);
      CompileRunResponse result = executor.compileAndRun(req);
      sendJson(exchange, 200, mapper.writeValueAsString(result));
    } catch (Exception e) {
      sendJson(
          exchange,
          400,
          mapper.writeValueAsString(
              Map.of("error", e.getMessage() != null ? e.getMessage() : "Invalid request")));
    }
  }

  private void handleTrace(HttpExchange exchange) throws IOException {
    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
      sendJson(exchange, 405, "{\"error\":\"Method Not Allowed\"}");
      return;
    }

    try (InputStream body = exchange.getRequestBody()) {
      CompileRunRequest req = mapper.readValue(body, CompileRunRequest.class);
      TraceExecutionResult result = traceExecutor.trace(req);
      sendJson(exchange, 200, mapper.writeValueAsString(result));
    } catch (Exception e) {
      sendJson(
          exchange,
          400,
          mapper.writeValueAsString(
              Map.of("error", e.getMessage() != null ? e.getMessage() : "Invalid trace request")));
    }
  }

  private void handlePartialRecover(HttpExchange exchange) throws IOException {
    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
      sendJson(exchange, 405, "{\"error\":\"Method Not Allowed\"}");
      return;
    }

    try (InputStream body = exchange.getRequestBody()) {
      @SuppressWarnings("unchecked")
      Map<String, Object> payload = mapper.readValue(body, Map.class);
      String sourceCode = payload.get("sourceCode") instanceof String s ? s : "";
      Integer upToLine =
          payload.get("upToLine") instanceof Number n ? n.intValue() : null;
      PartialCodeRecovery.RecoveryResult result =
          PartialCodeRecovery.recover(sourceCode, upToLine);
      sendJson(exchange, 200, mapper.writeValueAsString(result));
    } catch (Exception e) {
      sendJson(
          exchange,
          400,
          mapper.writeValueAsString(
              Map.of("error", e.getMessage() != null ? e.getMessage() : "Recovery failed")));
    }
  }

  private void handleCancel(HttpExchange exchange) throws IOException {
    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
      sendJson(exchange, 405, "{\"error\":\"Method Not Allowed\"}");
      return;
    }
    String path = exchange.getRequestURI().getPath();
    String executionId = path.substring("/cancel/".length());
    boolean killedRun = executor.cancel(executionId);
    boolean killedTrace = traceExecutor.cancel(executionId);
    sendJson(
        exchange,
        200,
        mapper.writeValueAsString(
            Map.of(
                "executionId",
                executionId,
                "cancelled",
                true,
                "killedActiveProcess",
                killedRun || killedTrace)));
  }

  private void handleNotFound(HttpExchange exchange) throws IOException {
    sendJson(exchange, 404, "{\"error\":\"Not Found\"}");
  }

  private static void sendJson(HttpExchange exchange, int statusCode, String body)
      throws IOException {
    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
    exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
    exchange.sendResponseHeaders(statusCode, bytes.length);
    try (OutputStream os = exchange.getResponseBody()) {
      os.write(bytes);
    }
  }

  private static String escapeJson(String value) {
    return value.replace("\\", "\\\\").replace("\"", "\\\"");
  }

  public static void main(String[] args) throws IOException {
    int port = Integer.parseInt(System.getenv().getOrDefault("JAVA_TRACER_PORT", "8085"));
    JavaTracerServer tracerServer = new JavaTracerServer(port);
    tracerServer.start();
    System.out.printf("CodeLens java-tracer listening on port %d%n", tracerServer.getPort());
  }
}
