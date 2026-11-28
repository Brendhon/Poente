package com.poente.api.assistant.infrastructure.gemini;

import static org.assertj.core.api.Assertions.*;

import com.google.genai.Client;
import com.google.genai.types.HttpOptions;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import com.poente.api.assistant.domain.*;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;

class GeminiAdapterTest {
    @Test
    void readsOfficialSdkStreamAndOmitsThoughtParts() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/",
                exchange -> {
                    exchange.getRequestBody().readAllBytes();
                    exchange.getResponseHeaders().set("Content-Type", "text/event-stream");
                    exchange.sendResponseHeaders(200, 0);
                    try (var body = exchange.getResponseBody()) {
                        body.write(
                                """
                                data: {"candidates":[{"content":{"role":"model","parts":[{"thought":true,"text":"privado"},{"text":"Bom "}]}}]}

                                data: {"candidates":[{"content":{"role":"model","parts":[{"text":"dia"}]},"finishReason":"STOP"}],"usageMetadata":{"totalTokenCount":15}}

                                """
                                        .getBytes(StandardCharsets.UTF_8));
                    }
                });
        server.start();
        try (var sdk =
                Client.builder()
                        .apiKey("local-test-key")
                        .httpOptions(
                                HttpOptions.builder()
                                        .baseUrl(
                                                "http://127.0.0.1:" + server.getAddress().getPort())
                                        .build())
                        .build()) {
            var adapter = new GeminiAdapter("gemini-test", sdk);
            var chunks = new ArrayList<String>();
            var text =
                    adapter.streamReply(
                            Operation.REPLY,
                            "Pt-BR",
                            List.of(
                                    new AssistantMessage(
                                            AssistantMessage.Role.USER, "Oi", Instant.now())),
                            100,
                            chunks::add);
            assertThat(text).isEqualTo("Bom dia");
            assertThat(chunks).containsExactly("Bom ", "dia");
        } finally {
            server.stop(0);
        }
    }
}
