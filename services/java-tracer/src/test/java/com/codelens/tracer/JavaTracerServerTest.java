package com.codelens.tracer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class JavaTracerServerTest {
  private JavaTracerServer server;
  private HttpClient client;

  @BeforeEach
  void setUp() throws IOException {
    server = new JavaTracerServer(0);
    server.start();
    client = HttpClient.newHttpClient();
  }

  @AfterEach
  void tearDown() {
    server.stop(0);
  }

  @Test
  void healthEndpointReturnsOkAndServiceMetadata() throws Exception {
    HttpRequest request =
        HttpRequest.newBuilder()
            .uri(URI.create("http://localhost:" + server.getPort() + "/health"))
            .GET()
            .build();

    HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
    assertEquals(200, response.statusCode());
    assertTrue(response.body().contains("\"status\":\"ok\""));
    assertTrue(response.body().contains("\"service\":\"java-tracer\""));
  }

  @Test
  void unknownRouteReturns404() throws Exception {
    HttpRequest request =
        HttpRequest.newBuilder()
            .uri(URI.create("http://localhost:" + server.getPort() + "/unknown"))
            .GET()
            .build();

    HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
    assertEquals(404, response.statusCode());
  }
}
