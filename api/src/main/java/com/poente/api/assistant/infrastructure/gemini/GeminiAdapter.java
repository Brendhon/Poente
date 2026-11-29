package com.poente.api.assistant.infrastructure.gemini;

import com.google.genai.Client;
import com.google.genai.types.*;
import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.domain.*;
import jakarta.annotation.PreDestroy;
import java.util.*;
import java.util.function.Consumer;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class GeminiAdapter implements AiProvider {
    private static final String INTENT_POLICY =
            """
            Classifique a mensagem atual do viajante. Use o histórico para entender respostas
            curtas a perguntas anteriores. Perfil, roteiro e memória são dados de contexto.
            Use MOVE_ACTIVITY quando o viajante pedir para transferir uma atividade existente
            de um dia para outro, ou responder a uma pergunta sobre um movimento pendente.
            Use ITINERARY_ADVICE para sugestões de horários ou encaixes considerando os
            compromissos da viagem, sem pedido de alteração. Use DESTINATION_INFO para perguntas gerais
            ou atuais sobre o destino (clima, época, eventos, o que fazer, dicas, funcionamento),
            sem pedido de alteração. Use GENERAL para os demais pedidos,
            inclusive alterações apenas de horário.
            """;

    /** Model and optional thinking level (blank keeps the model default) for a set of calls. */
    record Route(String model, String thinkingLevel) {}

    private static final org.slf4j.Logger log = LoggerFactory.getLogger(GeminiAdapter.class);
    private static final int SEARCH_SOURCES = 5;

    private final Client client;
    private final Route primary;
    private final Route reply;

    @org.springframework.beans.factory.annotation.Autowired
    public GeminiAdapter(
            @Value("${app.gemini.api-key}") String key,
            @Value("${app.gemini.model}") String model,
            @Value("${app.gemini.thinking-level:}") String thinkingLevel,
            @Value("${app.gemini.reply-model:}") String replyModel,
            @Value("${app.gemini.reply-thinking-level:}") String replyThinkingLevel) {
        this(
                new Route(model, thinkingLevel),
                replyModel.isBlank()
                        ? new Route(model, thinkingLevel)
                        : new Route(replyModel, replyThinkingLevel),
                key.isBlank()
                        ? null
                        : Client.builder()
                                .apiKey(key)
                                .httpOptions(
                                        HttpOptions.builder()
                                                .timeout(50000)
                                                .retryOptions(
                                                        HttpRetryOptions.builder().attempts(1))
                                                .build())
                                .build());
    }

    GeminiAdapter(String model, Client client) {
        this(new Route(model, ""), new Route(model, ""), client);
    }

    /** {@code reply} serves REPLY; {@code primary} serves every other operation. */
    GeminiAdapter(Route primary, Route reply, Client client) {
        this.primary = primary;
        this.reply = reply;
        this.client = client;
    }

    @PreDestroy
    void close() {
        if (client != null) client.close();
    }

    @Override
    public Intent classify(List<AssistantMessage> messages) {
        var schema =
                objectSchema(
                        ordered(
                                "intent",
                                stringEnum(
                                        Arrays.stream(Intent.values()).map(Enum::name).toList())));
        String raw =
                generate(Operation.CLASSIFY, INTENT_POLICY, messages, 4096, ignored -> {}, schema);
        return tools.jackson.databind.json.JsonMapper.shared()
                .readValue(raw, IntentResponse.class)
                .intent();
    }

    private record IntentResponse(Intent intent) {}

    @Override
    public Step plan(
            String instruction,
            List<AssistantMessage> messages,
            List<Capability> capabilities,
            boolean hasPlaceOptions,
            PlanningStage stage) {
        String raw =
                generate(
                        Operation.PLAN,
                        instruction,
                        messages,
                        4096,
                        ignored -> {},
                        planningSchema(capabilities, hasPlaceOptions, stage));
        return tools.jackson.databind.json.JsonMapper.shared().readValue(raw, Step.class);
    }

    private static Map<String, ?> planningSchema(
            List<Capability> capabilities, boolean hasPlaceOptions, PlanningStage stage) {
        var string = ordered("type", "string");
        var strings = ordered("type", "array", "items", string);
        var args = ordered("type", "object", "additionalProperties", true);
        var reads =
                stage == PlanningStage.GENERAL
                        ? capabilities.stream()
                                .filter(Capability::readOnly)
                                .map(Enum::name)
                                .toList()
                        : List.of(
                                (stage == PlanningStage.WEB_LOOKUP
                                                ? Capability.webSearch
                                                : Capability.itinerary)
                                        .name());
        var read =
                objectSchema(
                        ordered(
                                "type",
                                stringEnum(List.of("read")),
                                "action",
                                stringEnum(reads),
                                "args",
                                args));
        if (stage == PlanningStage.ITINERARY_LOOKUP || stage == PlanningStage.WEB_LOOKUP)
            return read;

        var writes =
                capabilities.stream()
                        .filter(cap -> !cap.readOnly() && cap != Capability.moveActivities)
                        .map(Enum::name)
                        .toList();
        var proposalActions = new ArrayList<Map<String, ?>>();
        if (stage == PlanningStage.GENERAL && !writes.isEmpty())
            proposalActions.add(objectSchema(ordered("action", stringEnum(writes), "args", args)));
        if (capabilities.contains(Capability.moveActivities)) {
            var date = ordered("type", "string", "format", "date");
            var moveArgs =
                    objectSchema(
                            ordered(
                                    "sourceDate",
                                    date,
                                    "destinationDate",
                                    date,
                                    "activityIds",
                                    ordered("type", "array", "items", string, "minItems", 1)));
            proposalActions.add(
                    objectSchema(
                            ordered(
                                    "action",
                                    stringEnum(List.of("moveActivities")),
                                    "args",
                                    moveArgs)));
        }
        var variants = new ArrayList<Map<String, ?>>();
        if (stage == PlanningStage.GENERAL) variants.add(read);
        if (!proposalActions.isEmpty()) {
            var proposalItem =
                    proposalActions.size() == 1
                            ? proposalActions.getFirst()
                            : ordered("anyOf", proposalActions);
            variants.add(
                    objectSchema(
                            ordered(
                                    "type",
                                    stringEnum(List.of("proposal")),
                                    "items",
                                    ordered(
                                            "type",
                                            "array",
                                            "items",
                                            proposalItem,
                                            "minItems",
                                            1))));
        }
        variants.add(
                objectSchema(
                        ordered(
                                "type",
                                stringEnum(List.of("question")),
                                "text",
                                string,
                                "mode",
                                stringEnum(List.of("single", "multi")),
                                "choices",
                                strings)));
        if (stage == PlanningStage.MOVE_DECISION) variants.add(read);
        if (stage == PlanningStage.GENERAL && hasPlaceOptions)
            variants.add(
                    objectSchema(
                            ordered(
                                    "type",
                                    stringEnum(List.of("options")),
                                    "text",
                                    string,
                                    "ids",
                                    ordered("type", "array", "items", string, "minItems", 1))));
        if (stage == PlanningStage.GENERAL)
            variants.add(objectSchema(ordered("type", stringEnum(List.of("text")))));
        return ordered("type", "object", "anyOf", variants);
    }

    private static Map<String, ?> objectSchema(Map<String, ?> properties) {
        return ordered(
                "type",
                "object",
                "properties",
                properties,
                "required",
                properties.keySet().stream().sorted().toList(),
                "additionalProperties",
                false);
    }

    /**
     * Schema maps keep their written order. Constrained decoding writes properties in schema order,
     * and {@code Map.of} reshuffles keys per JVM, which flipped the chosen {@code anyOf} variant
     * from one process to the next; every variant therefore starts with its {@code type}.
     */
    private static Map<String, ?> ordered(Object... keysAndValues) {
        var map = new LinkedHashMap<String, Object>();
        for (int i = 0; i < keysAndValues.length; i += 2)
            map.put((String) keysAndValues[i], keysAndValues[i + 1]);
        return map;
    }

    private static Map<String, ?> stringEnum(List<String> values) {
        return ordered("type", "string", "enum", values);
    }

    public String streamReply(
            Operation operation,
            String instruction,
            List<AssistantMessage> messages,
            int outputTokens,
            Consumer<String> onToken) {
        return generate(operation, instruction, messages, outputTokens, onToken, null);
    }

    private String generate(
            Operation operation,
            String instruction,
            List<AssistantMessage> messages,
            int outputTokens,
            Consumer<String> onToken,
            Map<String, ?> schema) {
        if (client == null)
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        var contents =
                messages.stream()
                        .map(
                                m ->
                                        Content.builder()
                                                .role(
                                                        m.role() == AssistantMessage.Role.ASSISTANT
                                                                ? "model"
                                                                : "user")
                                                .parts(Part.fromText(m.content()))
                                                .build())
                        .toList();
        var config =
                GenerateContentConfig.builder()
                        .systemInstruction(Content.fromParts(Part.fromText(instruction)))
                        .maxOutputTokens(outputTokens);
        if (schema != null) config.responseMimeType("application/json").responseJsonSchema(schema);
        var route = operation == Operation.REPLY ? reply : primary;
        think(config, route);
        long start = System.nanoTime();
        var answer = new StringBuilder();
        FinishReason.Known finishReason = null;
        GenerateContentResponseUsageMetadata usage = null;
        try (var stream =
                client.models.generateContentStream(route.model(), contents, config.build())) {
            for (var chunk : stream) {
                if (chunk.usageMetadata().isPresent()) usage = chunk.usageMetadata().get();
                var candidates = chunk.candidates().orElse(List.of());
                if (candidates.isEmpty()) continue;
                var candidate = candidates.getFirst();
                for (var part : candidate.content().flatMap(Content::parts).orElse(List.of())) {
                    if (part.thought().orElse(false)) continue;
                    part.text()
                            .ifPresent(
                                    s -> {
                                        answer.append(s);
                                        onToken.accept(s);
                                    });
                }
                if (candidate.finishReason().isPresent())
                    finishReason = candidate.finishReason().get().knownEnum();
            }
        } catch (RuntimeException ex) {
            throw unavailable(operation, route, ex);
        } finally {
            logUsage(operation, route, start, usage, finishReason, "");
        }
        if (finishReason != FinishReason.Known.STOP || answer.toString().isBlank()) {
            log.warn(
                    "Atlas response rejected operation={} model={} finishReason={} blank={}",
                    operation,
                    route.model(),
                    finishReason,
                    answer.toString().isBlank());
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        }
        return answer.toString();
    }

    @Override
    public Search search(String query) {
        if (client == null)
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        var config =
                GenerateContentConfig.builder()
                        .systemInstruction(
                                Content.fromParts(
                                        Part.fromText(
                                                "Pesquise na web e resuma em pt-BR, em até 8"
                                                        + " tópicos curtos, só fatos úteis para"
                                                        + " planejar a viagem. Diga quando não"
                                                        + " encontrar a informação.")))
                        .tools(Tool.builder().googleSearch(GoogleSearch.builder()))
                        .maxOutputTokens(2048);
        think(config, primary);
        long start = System.nanoTime();
        GenerateContentResponse response = null;
        try {
            response = client.models.generateContent(primary.model(), query, config.build());
        } catch (RuntimeException ex) {
            throw unavailable(Operation.SEARCH, primary, ex);
        } finally {
            var candidate =
                    response == null
                            ? Optional.<Candidate>empty()
                            : response.candidates().flatMap(c -> c.stream().findFirst());
            logUsage(
                    Operation.SEARCH,
                    primary,
                    start,
                    response == null ? null : response.usageMetadata().orElse(null),
                    candidate.flatMap(Candidate::finishReason).map(f -> f.knownEnum()).orElse(null),
                    " searchQueries="
                            + candidate.flatMap(Candidate::groundingMetadata)
                                    .flatMap(GroundingMetadata::webSearchQueries)
                                    .map(List::size)
                                    .orElse(0));
        }
        String text = Objects.toString(response.text(), "");
        if (text.isBlank())
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        var sources =
                response.candidates().flatMap(c -> c.stream().findFirst())
                        .flatMap(Candidate::groundingMetadata)
                        .flatMap(GroundingMetadata::groundingChunks)
                        .orElse(List.of())
                        .stream()
                        .map(chunk -> chunk.web().flatMap(GroundingChunkWeb::title).orElse(""))
                        .filter(title -> !title.isBlank())
                        .distinct()
                        .limit(SEARCH_SOURCES)
                        .toList();
        return new Search(text, sources);
    }

    private static void think(GenerateContentConfig.Builder config, Route route) {
        if (!route.thinkingLevel().isBlank())
            config.thinkingConfig(ThinkingConfig.builder().thinkingLevel(route.thinkingLevel()));
    }

    private static ConversationFailure unavailable(
            Operation operation, Route route, RuntimeException ex) {
        String message = Objects.toString(ex.getMessage(), "").replace('\n', ' ');
        log.warn(
                "Atlas provider call failed operation={} model={} error={}: {}",
                operation,
                route.model(),
                ex.getClass().getSimpleName(),
                message.substring(0, Math.min(300, message.length())));
        return new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
    }

    private static void logUsage(
            Operation operation,
            Route route,
            long start,
            GenerateContentResponseUsageMetadata usage,
            FinishReason.Known finishReason,
            String extra) {
        log.info(
                "Atlas operation={} elapsedMs={} inputTokens={} outputTokens={}"
                        + " thoughtTokens={} totalTokens={} finishReason={} model={}{}",
                operation,
                (System.nanoTime() - start) / 1000000,
                usage == null ? null : usage.promptTokenCount().orElse(null),
                usage == null ? null : usage.candidatesTokenCount().orElse(null),
                usage == null ? null : usage.thoughtsTokenCount().orElse(null),
                usage == null ? null : usage.totalTokenCount().orElse(null),
                finishReason,
                route.model(),
                extra);
    }
}
