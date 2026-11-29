package com.poente.api.assistant.infrastructure.gemini;

import com.google.genai.Client;
import com.google.genai.types.*;
import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.AtlasPrompts;
import com.poente.api.assistant.application.port.AiMode;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.UsageMeter;
import com.poente.api.assistant.application.port.UsageMeter.Failure;
import com.poente.api.assistant.domain.*;
import jakarta.annotation.PreDestroy;
import java.io.InterruptedIOException;
import java.net.http.HttpTimeoutException;
import java.util.*;
import java.util.concurrent.TimeoutException;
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
    private static final int DEEP_THINKING_TOKENS = 16384;

    private final Client client;
    private final Route primary;
    private final Route reply;
    /** The DEEP mode's routes; null when no deep model is configured. */
    private final Route deepPrimary, deepReply;
    private final UsageMeter meter;

    @org.springframework.beans.factory.annotation.Autowired
    public GeminiAdapter(
            @Value("${app.gemini.api-key}") String key,
            @Value("${app.gemini.model}") String model,
            @Value("${app.gemini.thinking-level:}") String thinkingLevel,
            @Value("${app.gemini.reply-model:}") String replyModel,
            @Value("${app.gemini.reply-thinking-level:}") String replyThinkingLevel,
            @Value("${app.gemini.deep-model:}") String deepModel,
            @Value("${app.gemini.deep-thinking-level:}") String deepThinkingLevel,
            @Value("${app.gemini.deep-reply-model:}") String deepReplyModel,
            @Value("${app.gemini.deep-reply-thinking-level:}") String deepReplyThinkingLevel,
            UsageMeter meter) {
        this(
                new Route(model, thinkingLevel),
                replyModel.isBlank()
                        ? new Route(model, thinkingLevel)
                        : new Route(replyModel, replyThinkingLevel),
                deepModel.isBlank() ? null : new Route(deepModel, deepThinkingLevel),
                deepModel.isBlank()
                        ? null
                        : deepReplyModel.isBlank()
                                ? new Route(deepModel, deepThinkingLevel)
                                : new Route(deepReplyModel, deepReplyThinkingLevel),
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
                                .build(),
                meter);
    }

    GeminiAdapter(String model, Client client, UsageMeter meter) {
        this(new Route(model, ""), new Route(model, ""), client, meter);
    }

    GeminiAdapter(Route primary, Route reply, Client client, UsageMeter meter) {
        this(primary, reply, null, null, client, meter);
    }

    /**
     * {@code reply} serves REPLY; {@code primary} serves every other operation. The deep pair
     * replaces them for a DEEP turn.
     */
    GeminiAdapter(
            Route primary,
            Route reply,
            Route deepPrimary,
            Route deepReply,
            Client client,
            UsageMeter meter) {
        this.primary = primary;
        this.reply = reply;
        this.deepPrimary = deepPrimary;
        this.deepReply = deepReply;
        this.client = client;
        this.meter = meter;
    }

    @Override
    public boolean supports(AiMode mode) {
        return mode == AiMode.FAST || deepPrimary != null;
    }

    /**
     * Thinking tokens count against the output cap, so a deep route gets room to reason on top of
     * the answer's own budget; without it a high thinking level truncates searches and plans.
     */
    private int budget(Route route, int tokens) {
        return route == deepPrimary || route == deepReply ? tokens + DEEP_THINKING_TOKENS : tokens;
    }

    private Route route(Operation operation) {
        boolean deep = AiMode.current() == AiMode.DEEP && deepPrimary != null;
        if (operation == Operation.REPLY) return deep ? deepReply : reply;
        return deep ? deepPrimary : primary;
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
        var route = route(operation);
        if (client == null) throw unconfigured(operation, route);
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
                        .maxOutputTokens(budget(route, outputTokens));
        if (schema != null) config.responseMimeType("application/json").responseJsonSchema(schema);
        think(config, route);
        long start = System.nanoTime();
        var answer = new StringBuilder();
        FinishReason.Known finishReason = null;
        GenerateContentResponseUsageMetadata usage = null;
        Failure failure = null;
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
            failure = category(ex);
            throw unavailable(operation, route, ex);
        } finally {
            if (failure == null
                    && (finishReason != FinishReason.Known.STOP || answer.toString().isBlank()))
                failure =
                        finishReason == FinishReason.Known.MAX_TOKENS
                                ? Failure.TRUNCATED
                                : Failure.PROVIDER;
            logUsage(operation, route, start, usage, finishReason, "");
            record(operation, route, start, usage, 0, failure);
        }
        if (failure != null) {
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
        var route = route(Operation.SEARCH);
        if (client == null) throw unconfigured(Operation.SEARCH, route);
        var config =
                GenerateContentConfig.builder()
                        .systemInstruction(
                                Content.fromParts(
                                        Part.fromText(AtlasPrompts.SEARCH)))
                        .tools(Tool.builder().googleSearch(GoogleSearch.builder()))
                        .maxOutputTokens(budget(route, 2048));
        think(config, route);
        long start = System.nanoTime();
        GenerateContentResponse response = null;
        Failure failure = null;
        String text = "";
        try {
            response = client.models.generateContent(route.model(), query, config.build());
            text = Objects.toString(response.text(), "");
        } catch (RuntimeException ex) {
            failure = category(ex);
            throw unavailable(Operation.SEARCH, route, ex);
        } finally {
            var candidate =
                    response == null
                            ? Optional.<Candidate>empty()
                            : response.candidates().flatMap(c -> c.stream().findFirst());
            var finishReason =
                    candidate.flatMap(Candidate::finishReason).map(f -> f.knownEnum()).orElse(null);
            int searches =
                    candidate.flatMap(Candidate::groundingMetadata)
                            .flatMap(GroundingMetadata::webSearchQueries)
                            .map(List::size)
                            .orElse(0);
            if (failure == null && text.isBlank())
                failure =
                        finishReason == FinishReason.Known.MAX_TOKENS
                                ? Failure.TRUNCATED
                                : Failure.PROVIDER;
            var usage = response == null ? null : response.usageMetadata().orElse(null);
            logUsage(
                    Operation.SEARCH,
                    route,
                    start,
                    usage,
                    finishReason,
                    " searchQueries=" + searches);
            record(Operation.SEARCH, route, start, usage, searches, failure);
        }
        if (failure != null)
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

    /** A missing API key fails the call before it reaches the provider. */
    private ConversationFailure unconfigured(Operation operation, Route route) {
        meter.record(
                new UsageMeter.Usage(
                        operation, route.model(), null, null, null, 0, 0, Failure.PROVIDER));
        return new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
    }

    private static Failure category(Throwable ex) {
        for (var cursor = ex; cursor != null; cursor = cursor.getCause())
            if (cursor instanceof InterruptedIOException
                    || cursor instanceof HttpTimeoutException
                    || cursor instanceof TimeoutException) return Failure.TIMEOUT;
        return Failure.PROVIDER;
    }

    private void record(
            Operation operation,
            Route route,
            long start,
            GenerateContentResponseUsageMetadata usage,
            int searches,
            Failure failure) {
        meter.record(
                new UsageMeter.Usage(
                        operation,
                        route.model(),
                        input(usage),
                        usage == null ? null : usage.candidatesTokenCount().orElse(null),
                        usage == null ? null : usage.thoughtsTokenCount().orElse(null),
                        (System.nanoTime() - start) / 1000000,
                        searches,
                        failure));
    }

    /** Billed input: the prompt plus what a tool such as web search added to it. */
    private static Integer input(GenerateContentResponseUsageMetadata usage) {
        if (usage == null || usage.promptTokenCount().isEmpty()) return null;
        return usage.promptTokenCount().get() + usage.toolUsePromptTokenCount().orElse(0);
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
