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
            compromissos da viagem, sem pedido de alteração. Use GENERAL para os demais pedidos,
            inclusive alterações apenas de horário.
            """;

    private final Client client;
    private final String model;

    @org.springframework.beans.factory.annotation.Autowired
    public GeminiAdapter(
            @Value("${app.gemini.api-key}") String key,
            @Value("${app.gemini.model}") String model) {
        this(
                model,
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
        this.model = model;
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
                        Map.of(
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
        var string = Map.of("type", "string");
        var strings = Map.of("type", "array", "items", string);
        var args = Map.of("type", "object", "additionalProperties", true);
        var reads =
                stage == PlanningStage.GENERAL
                        ? capabilities.stream()
                                .filter(Capability::readOnly)
                                .map(Enum::name)
                                .toList()
                        : List.of(Capability.itinerary.name());
        var read =
                objectSchema(
                        Map.of(
                                "type",
                                stringEnum(List.of("read")),
                                "action",
                                stringEnum(reads),
                                "args",
                                args));
        if (stage == PlanningStage.ITINERARY_LOOKUP) return read;

        var writes =
                capabilities.stream()
                        .filter(cap -> !cap.readOnly() && cap != Capability.moveActivities)
                        .map(Enum::name)
                        .toList();
        var proposalActions = new ArrayList<Map<String, ?>>();
        if (stage == PlanningStage.GENERAL && !writes.isEmpty())
            proposalActions.add(objectSchema(Map.of("action", stringEnum(writes), "args", args)));
        if (capabilities.contains(Capability.moveActivities)) {
            var date = Map.of("type", "string", "format", "date");
            var moveArgs =
                    objectSchema(
                            Map.of(
                                    "sourceDate",
                                    date,
                                    "destinationDate",
                                    date,
                                    "activityIds",
                                    Map.of("type", "array", "items", string, "minItems", 1)));
            proposalActions.add(
                    objectSchema(
                            Map.of(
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
                            : Map.of("anyOf", proposalActions);
            variants.add(
                    objectSchema(
                            Map.of(
                                    "type",
                                    stringEnum(List.of("proposal")),
                                    "items",
                                    Map.of(
                                            "type",
                                            "array",
                                            "items",
                                            proposalItem,
                                            "minItems",
                                            1))));
        }
        variants.add(
                objectSchema(
                        Map.of(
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
                            Map.of(
                                    "type",
                                    stringEnum(List.of("options")),
                                    "text",
                                    string,
                                    "ids",
                                    Map.of("type", "array", "items", string, "minItems", 1))));
        if (stage == PlanningStage.GENERAL)
            variants.add(objectSchema(Map.of("type", stringEnum(List.of("text")))));
        return Map.of("type", "object", "anyOf", variants);
    }

    private static Map<String, ?> objectSchema(Map<String, ?> properties) {
        return Map.of(
                "type",
                "object",
                "properties",
                properties,
                "required",
                properties.keySet().stream().sorted().toList(),
                "additionalProperties",
                false);
    }

    private static Map<String, ?> stringEnum(List<String> values) {
        return Map.of("type", "string", "enum", values);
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
        long start = System.nanoTime();
        var answer = new StringBuilder();
        FinishReason.Known finishReason = null;
        GenerateContentResponseUsageMetadata usage = null;
        try (var stream = client.models.generateContentStream(model, contents, config.build())) {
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
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        } finally {
            LoggerFactory.getLogger(GeminiAdapter.class)
                    .info(
                            "Atlas operation={} elapsedMs={} inputTokens={} outputTokens={}"
                                    + " thoughtTokens={} totalTokens={} finishReason={}",
                            operation,
                            (System.nanoTime() - start) / 1000000,
                            usage == null ? null : usage.promptTokenCount().orElse(null),
                            usage == null ? null : usage.candidatesTokenCount().orElse(null),
                            usage == null ? null : usage.thoughtsTokenCount().orElse(null),
                            usage == null ? null : usage.totalTokenCount().orElse(null),
                            finishReason);
        }
        if (finishReason != FinishReason.Known.STOP || answer.toString().isBlank())
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        return answer.toString();
    }
}
