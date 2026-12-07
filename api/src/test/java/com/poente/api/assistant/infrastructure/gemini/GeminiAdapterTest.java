package com.poente.api.assistant.infrastructure.gemini;

import static org.assertj.core.api.Assertions.*;

import com.google.genai.Client;
import com.google.genai.types.HttpOptions;
import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.AtlasPrompts;
import com.poente.api.assistant.application.port.AiMode;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import com.poente.api.assistant.application.port.UsageMeter;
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
        var capabilities =
                List.of(
                        Capability.itinerary,
                        Capability.placesText,
                        Capability.updateActivity,
                        Capability.moveActivities);
        var schemas = new LinkedBlockingQueue<JsonNode>();
        var replies =
                new LinkedBlockingQueue<>(
                        List.of(
                                "{\"intent\":\"MOVE_ACTIVITY\",\"extraQuestion\":true}",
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
            var adapter = new GeminiAdapter("gemini-test", sdk, ignored -> {});
            var messages =
                    List.of(
                            new AssistantMessage(
                                    AssistantMessage.Role.USER,
                                    "Mova o passeio para terça.",
                                    Instant.now()));
            assertThat(adapter.classify(messages))
                    .isEqualTo(new AiProvider.Classification(Intent.MOVE_ACTIVITY, true));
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
        // Each call carries its own schema; their structure is covered by PlanningSchemaTest.
        // JsonNode equality ignores key order, so the order sent on the wire is checked apart.
        assertThat(schemas.peek().path("properties").properties().iterator().next().getKey())
                .isEqualTo("intent");
        assertThat(schemas.remove()).isEqualTo(json.valueToTree(PlanningSchema.intent()));
        for (var stage :
                List.of(
                        PlanningStage.ITINERARY_LOOKUP,
                        PlanningStage.MOVE_DECISION,
                        PlanningStage.MOVE_RESOLUTION)) {
            var sent = schemas.peek();
            var variants =
                    sent.has("anyOf") ? sent.path("anyOf").valueStream().toList() : List.of(sent);
            assertThat(variants)
                    .allSatisfy(
                            variant ->
                                    assertThat(
                                                    variant.path("properties")
                                                            .properties()
                                                            .iterator()
                                                            .next()
                                                            .getKey())
                                            .isEqualTo("type"));
            assertThat(schemas.remove())
                    .isEqualTo(
                            json.valueToTree(
                                    PlanningSchema.forStage(
                                            capabilities,
                                            stage != PlanningStage.ITINERARY_LOOKUP,
                                            stage)));
        }
    }

    @Test
    void optionsReplySendsOneNotePerCardAndParsesTheIntroAndNotes() throws Exception {
        var json = JsonMapper.shared();
        var requests = new LinkedBlockingQueue<JsonNode>();
        String reply = "{\"intro\":\"Duas opções.\",\"notes\":[\"Perto.\",\"Barato.\"]}";
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/",
                exchange -> {
                    requests.add(json.readTree(exchange.getRequestBody()));
                    String frame =
                            """
                            data: {"candidates":[{"content":{"parts":[{"text":%s}]},"finishReason":"STOP"}]}

                            """
                                    .formatted(json.writeValueAsString(reply));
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
            var adapter = new GeminiAdapter("gemini-test", sdk, ignored -> {});
            var messages =
                    List.of(
                            new AssistantMessage(
                                    AssistantMessage.Role.USER,
                                    "Cards exibidos: A; B.",
                                    Instant.now()));
            assertThat(adapter.optionsReply("Explique os cards", messages, 2))
                    .isEqualTo(
                            new AiProvider.OptionsReply("Duas opções.", List.of("Perto.", "Barato.")));
        } finally {
            server.stop(0);
        }
        var sent = requests.remove();
        assertThat(sent.at("/generationConfig/responseMimeType").asString())
                .isEqualTo("application/json");
        assertThat(sent.at("/generationConfig/responseJsonSchema"))
                .isEqualTo(json.valueToTree(PlanningSchema.optionsReply(2)));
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
            var adapter = new GeminiAdapter("gemini-test", sdk, ignored -> {});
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

    @Test
    void routesEachOperationAndLetsDeepOverrideOnlyPlanAndReply() throws Exception {
        var json = JsonMapper.shared();
        var requests = new LinkedBlockingQueue<String>();
        var replies =
                new LinkedBlockingQueue<>(
                        List.of(
                                "{\"intent\":\"GENERAL\",\"extraQuestion\":false}",
                                "Plano",
                                "Oi",
                                "{\"intent\":\"GENERAL\",\"extraQuestion\":false}",
                                "Plano",
                                "Oi",
                                "Plano"));
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/",
                exchange -> {
                    var request = json.readTree(exchange.getRequestBody());
                    requests.add(
                            exchange.getRequestURI().getPath()
                                    + " "
                                    + request.at("/generationConfig/maxOutputTokens").asInt()
                                    + " "
                                    + request.at("/generationConfig/thinkingConfig/thinkingLevel")
                                            .asString("none"));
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
            var messages =
                    List.of(new AssistantMessage(AssistantMessage.Role.USER, "Oi", Instant.now()));
            var routes = new EnumMap<Operation, GeminiRoutes.Route>(Operation.class);
            routes.put(Operation.CLASSIFY, new GeminiRoutes.Route("gemini-light", "MINIMAL"));
            routes.put(Operation.COMPACT, new GeminiRoutes.Route("gemini-light", "MINIMAL"));
            routes.put(Operation.SEARCH, new GeminiRoutes.Route("gemini-light", "LOW"));
            routes.put(Operation.PLAN, new GeminiRoutes.Route("gemini-plan", "LOW"));
            routes.put(Operation.REPLY, new GeminiRoutes.Route("gemini-reply", "MEDIUM"));
            var adapter =
                    new GeminiAdapter(
                            new GeminiRoutes(
                                    "",
                                    routes,
                                    Map.of(
                                            Operation.PLAN,
                                            new GeminiRoutes.Route("gemini-deep-plan", "HIGH"),
                                            Operation.REPLY,
                                            new GeminiRoutes.Route("gemini-deep-reply", "XHIGH"))),
                            sdk,
                            ignored -> {});
            Runnable turn =
                    () -> {
                        adapter.classify(messages);
                        adapter.streamReply(Operation.PLAN, "Pt-BR", messages, 100, ignored -> {});
                        adapter.streamReply(
                                Operation.REPLY, "Pt-BR", messages, 100, ignored -> {});
                    };
            turn.run();
            AiMode.using(
                    AiMode.DEEP,
                    () -> {
                        turn.run();
                        return null;
                    });
            adapter.streamReply(Operation.PLAN, "Pt-BR", messages, 100, ignored -> {});
            assertThat(adapter.supports(AiMode.DEEP)).isTrue();
            assertThat(new GeminiAdapter("gemini-test", sdk, ignored -> {}).supports(AiMode.DEEP))
                    .isFalse();
        } finally {
            server.stop(0);
        }
        // A route that reasons gets room for its thinking on top of the answer's own budget.
        assertThat(requests.remove()).contains("gemini-light:").endsWith(" 4096 MINIMAL");
        assertThat(requests.remove()).contains("gemini-plan:").endsWith(" 16484 LOW");
        assertThat(requests.remove()).contains("gemini-reply:").endsWith(" 16484 MEDIUM");
        // DEEP leaves classification on its light model and moves planning and replies.
        assertThat(requests.remove()).contains("gemini-light:").endsWith(" 4096 MINIMAL");
        assertThat(requests.remove()).contains("gemini-deep-plan:").endsWith(" 16484 HIGH");
        assertThat(requests.remove()).contains("gemini-deep-reply:").endsWith(" 16484 XHIGH");
        // Once the DEEP turn ends, the thread is back on the fast routes.
        assertThat(requests.remove()).contains("gemini-plan:").endsWith(" 16484 LOW");
    }

    @Test
    void routesNeedEveryOperationAndDeepOverridesOnlyPlanAndReply() {
        var routes = new EnumMap<Operation, GeminiRoutes.Route>(Operation.class);
        for (var operation : Operation.values())
            routes.put(operation, new GeminiRoutes.Route("gemini-test", ""));
        var partial = new EnumMap<>(routes);
        partial.remove(Operation.SEARCH);
        assertThatThrownBy(() -> new GeminiRoutes("", partial, Map.of()))
                .hasMessageContaining("SEARCH");
        assertThatThrownBy(
                        () ->
                                new GeminiRoutes(
                                        "",
                                        routes,
                                        Map.of(
                                                Operation.CLASSIFY,
                                                new GeminiRoutes.Route("gemini-deep", "HIGH"))))
                .hasMessageContaining("CLASSIFY");
        // One deep override serves both deep operations.
        var half =
                new GeminiRoutes(
                        "",
                        routes,
                        Map.of(Operation.PLAN, new GeminiRoutes.Route("gemini-deep", "HIGH")));
        assertThat(half.route(Operation.REPLY, AiMode.DEEP).model()).isEqualTo("gemini-deep");
        // A blank deep model turns the mode off.
        var off =
                new GeminiRoutes(
                        "", routes, Map.of(Operation.PLAN, new GeminiRoutes.Route(" ", "HIGH")));
        assertThat(off.deepAvailable()).isFalse();
    }

    @Test
    void searchSendsGoogleSearchToolAndReturnsSummaryWithSourcesAndSuggestions() throws Exception {
        var json = JsonMapper.shared();
        var requests = new LinkedBlockingQueue<JsonNode>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/",
                exchange -> {
                    requests.add(json.readTree(exchange.getRequestBody()));
                    byte[] body =
                            """
                            {"candidates":[{"content":{"parts":[{"text":"Abril tem chuvas."}]},"finishReason":"STOP",
                             "groundingMetadata":{"webSearchQueries":["clima Recife abril"],
                              "searchEntryPoint":{"renderedContent":"<div>sugestões</div>"},
                              "groundingChunks":[{"web":{"title":"site-a.com","uri":"https://a"}},{"web":{"title":"site-a.com","uri":"https://b"}},{"web":{"title":"sem-link.com"}},{"web":{"title":"http.com","uri":"http://h"}},
                               {"web":{"title":"site-b.com","uri":"https://c"}},{"web":{"title":"site-c.com","uri":"https://d"}},{"web":{"title":"site-d.com","uri":"https://e"}},
                               {"web":{"title":"site-e.com","uri":"https://f"}},{"web":{"title":"site-f.com","uri":"https://g"}}]}}],
                             "usageMetadata":{"promptTokenCount":12,"toolUsePromptTokenCount":800,"candidatesTokenCount":5}}
                            """
                                    .getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().set("Content-Type", "application/json");
                    exchange.sendResponseHeaders(200, body.length);
                    try (var out = exchange.getResponseBody()) {
                        out.write(body);
                    }
                });
        server.start();
        var calls = new ArrayList<UsageMeter.Usage>();
        try (var sdk =
                Client.builder()
                        .apiKey("local-test-key")
                        .httpOptions(
                                HttpOptions.builder()
                                        .baseUrl(
                                                "http://127.0.0.1:" + server.getAddress().getPort())
                                        .build())
                        .build()) {
            var found =
                    new GeminiAdapter("gemini-plan", sdk, calls::add)
                            .search("Como é o clima em abril?");
            assertThat(found.text()).isEqualTo("Abril tem chuvas.");
            assertThat(found.sources())
                    .containsExactly(
                            new AiProvider.Source("site-a.com", "https://a"),
                            new AiProvider.Source("site-b.com", "https://c"),
                            new AiProvider.Source("site-c.com", "https://d"),
                            new AiProvider.Source("site-d.com", "https://e"),
                            new AiProvider.Source("site-e.com", "https://f"));
            assertThat(found.suggestions()).isEqualTo("<div>sugestões</div>");
        } finally {
            server.stop(0);
        }
        var request = requests.remove();
        assertThat(request.at("/tools/0/googleSearch").isObject()).isTrue();
        assertThat(request.at("/generationConfig/responseJsonSchema").isMissingNode()).isTrue();
        assertThat(calls)
                .singleElement()
                .satisfies(
                        u -> {
                            assertThat(u.operation()).isEqualTo(Operation.SEARCH);
                            assertThat(u.model()).isEqualTo("gemini-plan");
                            assertThat(u.inputTokens()).isEqualTo(812);
                            assertThat(u.outputTokens()).isEqualTo(5);
                            assertThat(u.reasoningTokens()).isNull();
                            assertThat(u.searches()).isEqualTo(1);
                            assertThat(u.failure()).isNull();
                        });
    }

    @Test
    void recordsTokensModelAndLatencyOfAStreamedCall() throws Exception {
        var calls =
                callWith(
                        200,
                        0,
                        """
                        data: {"candidates":[{"content":{"parts":[{"text":"Oi"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":30,"candidatesTokenCount":4,"thoughtsTokenCount":9}}

                        """);
        assertThat(calls)
                .singleElement()
                .isEqualTo(new UsageMeter.Usage(Operation.REPLY, "gemini-test", 30, 4, 9, calls.getFirst().latencyMs(), 0, null));
        assertThat(calls.getFirst().latencyMs()).isNotNegative();
    }

    @Test
    void recordsOnlyAFailureCategoryWhenACallFails() throws Exception {
        assertThat(
                        callWith(
                                200,
                                0,
                                """
                                data: {"candidates":[{"content":{"parts":[{"text":"Corta"}]},"finishReason":"MAX_TOKENS"}],"usageMetadata":{"promptTokenCount":30,"candidatesTokenCount":100}}

                                """))
                .singleElement()
                .satisfies(
                        u -> {
                            assertThat(u.failure()).isEqualTo(UsageMeter.Failure.TRUNCATED);
                            assertThat(u.outputTokens()).isEqualTo(100);
                        });
        assertThat(callWith(500, 0, "{\"error\":{\"code\":500,\"message\":\"secret detail\"}}"))
                .singleElement()
                .extracting(UsageMeter.Usage::failure)
                .isEqualTo(UsageMeter.Failure.PROVIDER);
        assertThat(callWith(200, 3000, ""))
                .singleElement()
                .extracting(UsageMeter.Usage::failure)
                .isEqualTo(UsageMeter.Failure.TIMEOUT);
    }

    @Test
    void keepsTheCompleteLinesOfACompactionCutAtTheOutputCap() throws Exception {
        String cut =
                """
                data: {"candidates":[{"content":{"parts":[{"text":"Fatos:\\n- Praia cedo\\nDecisões:\\n- Mus"}]},"finishReason":"MAX_TOKENS"}],"usageMetadata":{"promptTokenCount":30,"candidatesTokenCount":100}}

                """;
        var compact = stream(Operation.COMPACT, 200, 0, cut);
        assertThat(compact.answer()).isEqualTo("Fatos:\n- Praia cedo");
        assertThat(compact.calls())
                .singleElement()
                .extracting(UsageMeter.Usage::failure)
                .isEqualTo(UsageMeter.Failure.TRUNCATED);
        assertThat(stream(Operation.REPLY, 200, 0, cut).answer()).isNull();
    }

    @Test
    void retriesAToolCallTheReplyDoesNotOfferOnceAsTextOnly() throws Exception {
        var requests = new ArrayList<JsonNode>();
        var streamed =
                stream(
                        Operation.REPLY,
                        200,
                        0,
                        requests,
                        MALFORMED,
                        """
                        data: {"candidates":[{"content":{"parts":[{"text":"Ingressos custam R$ 100."}]},"finishReason":"STOP"}]}

                        """);
        assertThat(streamed.answer()).isEqualTo("Ingressos custam R$ 100.");
        assertThat(streamed.calls())
                .extracting(UsageMeter.Usage::failure)
                .containsExactly(UsageMeter.Failure.PROVIDER, null);
        assertThat(requests)
                .extracting(r -> r.at("/systemInstruction/parts/0/text").asString())
                .containsExactly("Pt-BR", "Pt-BR " + AtlasPrompts.TEXT_ONLY);
    }

    @Test
    void failsWhenTheTextOnlyRetryReachesForAToolAgain() throws Exception {
        var streamed = stream(Operation.REPLY, 200, 0, new ArrayList<>(), MALFORMED, MALFORMED);
        assertThat(streamed.answer()).isNull();
        assertThat(streamed.calls())
                .extracting(UsageMeter.Usage::failure)
                .containsExactly(UsageMeter.Failure.PROVIDER, UsageMeter.Failure.PROVIDER);
    }

    private static final String MALFORMED =
            """
            data: {"candidates":[{"content":{"parts":[]},"finishReason":"MALFORMED_FUNCTION_CALL"}],"usageMetadata":{"promptTokenCount":30,"candidatesTokenCount":38}}

            """;

    private static List<UsageMeter.Usage> callWith(int status, long delayMs, String body)
            throws Exception {
        return stream(Operation.REPLY, status, delayMs, body).calls();
    }

    /** The recorded calls and the returned text, null when the call was rejected. */
    private record Streamed(List<UsageMeter.Usage> calls, String answer) {}

    private static Streamed stream(Operation operation, int status, long delayMs, String body)
            throws Exception {
        return stream(operation, status, delayMs, new ArrayList<>(), body);
    }

    /**
     * Streams one {@code operation} against a server answering {@code status} with the next of
     * {@code bodies} (the last one repeats) after {@code delayMs}, through a client that times out
     * after 500 ms. Each request body lands in {@code requests}.
     */
    private static Streamed stream(
            Operation operation,
            int status,
            long delayMs,
            List<JsonNode> requests,
            String... bodies)
            throws Exception {
        var json = JsonMapper.shared();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/",
                exchange -> {
                    try {
                        Thread.sleep(delayMs);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                    String body;
                    synchronized (requests) {
                        requests.add(json.readTree(exchange.getRequestBody()));
                        body = bodies[Math.min(requests.size(), bodies.length) - 1];
                    }
                    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders()
                            .set("Content-Type", status == 200 ? "text/event-stream" : "application/json");
                    exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
                    try (var out = exchange.getResponseBody()) {
                        out.write(bytes);
                    } catch (java.io.IOException closed) {
                        // The client gave up first.
                    }
                });
        server.start();
        var calls = new ArrayList<UsageMeter.Usage>();
        String answer = null;
        try (var sdk =
                Client.builder()
                        .apiKey("local-test-key")
                        .httpOptions(
                                HttpOptions.builder()
                                        .baseUrl(
                                                "http://127.0.0.1:" + server.getAddress().getPort())
                                        .timeout(500)
                                        .retryOptions(
                                                com.google.genai.types.HttpRetryOptions.builder()
                                                        .attempts(1))
                                        .build())
                        .build()) {
            var adapter = new GeminiAdapter("gemini-test", sdk, calls::add);
            var messages =
                    List.of(new AssistantMessage(AssistantMessage.Role.USER, "Oi", Instant.now()));
            try {
                answer = adapter.streamReply(operation, "Pt-BR", messages, 100, ignored -> {});
            } catch (ConversationFailure expected) {
                assertThat(expected.reason())
                        .isEqualTo(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
            }
        } finally {
            server.stop(0);
        }
        return new Streamed(calls, answer);
    }
}
