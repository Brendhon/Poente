package com.poente.api.assistant.infrastructure.gemini;

import static org.assertj.core.api.Assertions.*;

import com.google.genai.Client;
import com.google.genai.types.HttpOptions;
import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import com.poente.api.assistant.domain.*;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.LinkedBlockingQueue;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class GeminiAdapterTest {
    @Test
    void sendsSeparateSchemasForIntentAndMovePlanningStages() throws Exception {
        var json = JsonMapper.shared();
        var schemas = new LinkedBlockingQueue<JsonNode>();
        var replies =
                new LinkedBlockingQueue<>(
                        List.of(
                                "{\"intent\":\"MOVE_ACTIVITY\"}",
                                "{\"type\":\"read\",\"action\":\"itinerary\"}",
                                "{\"type\":\"read\",\"action\":\"itinerary\"}",
                                "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Qual?\",\"choices\":[\"9h\",\"15h\"]}"));
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/",
                exchange -> {
                    var request = json.readTree(exchange.getRequestBody());
                    schemas.add(request.at("/generationConfig/responseJsonSchema"));
                    String frame =
                            """
                            data: {"candidates":[{"content":{"parts":[{"text":%s}]},"finishReason":"STOP"}]}

                            """
                                    .formatted(json.writeValueAsString(replies.remove()));
                    exchange.getResponseHeaders().set("Content-Type", "text/event-stream");
                    exchange.sendResponseHeaders(200, 0);
                    try (var body = exchange.getResponseBody()) {
                        body.write(frame.getBytes(StandardCharsets.UTF_8));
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
            var messages =
                    List.of(
                            new AssistantMessage(
                                    AssistantMessage.Role.USER,
                                    "Mova o passeio para terça.",
                                    Instant.now()));
            var capabilities =
                    List.of(
                            Capability.itinerary,
                            Capability.placesText,
                            Capability.updateActivity,
                            Capability.moveActivities);
            assertThat(adapter.classify(messages)).isEqualTo(Intent.MOVE_ACTIVITY);
            assertThat(
                            adapter.plan(
                                            "Consulte o roteiro",
                                            messages,
                                            capabilities,
                                            false,
                                            PlanningStage.ITINERARY_LOOKUP)
                                    .action())
                    .isEqualTo("itinerary");
            assertThat(
                            adapter.plan(
                                            "Escolha o passo",
                                            messages,
                                            capabilities,
                                            true,
                                            PlanningStage.MOVE_DECISION)
                                    .type())
                    .isEqualTo("read");
            assertThat(
                            adapter.plan(
                                            "Pergunte ou proponha",
                                            messages,
                                            capabilities,
                                            true,
                                            PlanningStage.MOVE_RESOLUTION)
                                    .type())
                    .isEqualTo("question");
        } finally {
            server.stop(0);
        }
        assertThat(schemas.remove().at("/properties/intent/enum").toString())
                .isEqualTo("[\"GENERAL\",\"MOVE_ACTIVITY\",\"ITINERARY_ADVICE\"]");
        var lookup = schemas.remove();
        assertThat(lookup.at("/properties/type/enum").toString()).isEqualTo("[\"read\"]");
        assertThat(lookup.at("/properties/action/enum").toString()).isEqualTo("[\"itinerary\"]");
        var decision = schemas.remove().path("anyOf");
        assertThat(decision)
                .extracting(variant -> variant.at("/properties/type/enum/0").asString())
                .containsExactly("proposal", "question", "read");
        assertThat(decision.get(2).at("/properties/action/enum").toString())
                .isEqualTo("[\"itinerary\"]");
        assertThat(decision.get(0).at("/properties/items/items/properties/action/enum").toString())
                .isEqualTo("[\"moveActivities\"]");
        assertThat(schemas.remove().path("anyOf"))
                .extracting(variant -> variant.at("/properties/type/enum/0").asString())
                .containsExactly("proposal", "question");
    }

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
