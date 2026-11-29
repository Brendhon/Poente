package com.poente.api.assistant.infrastructure.gemini;

import com.google.genai.Client;
import com.google.genai.types.*;
import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.AtlasPrompts;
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
        String raw =
                generate(
                        Operation.CLASSIFY,
                        AtlasPrompts.INTENT,
                        messages,
                        4096,
                        ignored -> {},
                        PlanningSchema.intent());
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
                        PlanningSchema.forStage(capabilities, hasPlaceOptions, stage));
        return tools.jackson.databind.json.JsonMapper.shared().readValue(raw, Step.class);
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
                                        Part.fromText(AtlasPrompts.SEARCH)))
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
        var grounding =
                response.candidates()
                        .flatMap(c -> c.stream().findFirst())
                        .flatMap(Candidate::groundingMetadata);
        var titles = new HashSet<String>();
        var sources =
                grounding
                        .flatMap(GroundingMetadata::groundingChunks)
                        .orElse(List.of())
                        .stream()
                        .flatMap(chunk -> chunk.web().stream())
                        .map(web -> new Source(web.title().orElse("").strip(), web.uri().orElse("")))
                        .filter(s -> !s.title().isBlank() && s.url().startsWith("https://"))
                        .filter(s -> titles.add(s.title()))
                        .limit(SEARCH_SOURCES)
                        .toList();
        String suggestions =
                grounding
                        .flatMap(GroundingMetadata::searchEntryPoint)
                        .flatMap(SearchEntryPoint::renderedContent)
                        .orElse("");
        return new Search(text, sources, suggestions);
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
