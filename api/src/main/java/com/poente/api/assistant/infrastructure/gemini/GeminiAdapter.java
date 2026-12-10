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
import com.poente.api.assistant.infrastructure.gemini.GeminiRoutes.Route;
import com.poente.api.shared.i18n.SupportedLocale;
import jakarta.annotation.PreDestroy;
import java.io.InterruptedIOException;
import java.net.http.HttpTimeoutException;
import java.util.*;
import java.util.concurrent.TimeoutException;
import java.util.function.Consumer;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
@EnableConfigurationProperties(GeminiRoutes.class)
public class GeminiAdapter implements AiProvider {
    private static final org.slf4j.Logger log = LoggerFactory.getLogger(GeminiAdapter.class);
    private static final int THINKING_TOKENS = 16384;

    private final Client client;
    private final GeminiRoutes routes;
    private final UsageMeter meter;

    @Autowired
    public GeminiAdapter(GeminiRoutes routes, UsageMeter meter) {
        this(
                routes,
                routes.apiKey().isBlank()
                        ? null
                        : Client.builder()
                                .apiKey(routes.apiKey())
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
        this(GeminiRoutes.uniform(model), client, meter);
    }

    GeminiAdapter(GeminiRoutes routes, Client client, UsageMeter meter) {
        this.routes = routes;
        this.client = client;
        this.meter = meter;
    }

    @Override
    public boolean supports(AiMode mode) {
        return mode == AiMode.FAST || routes.deepAvailable();
    }

    /**
     * Thinking tokens count against the output cap, so any route that reasons gets room for it on
     * top of the answer's own budget; a blank level is the model's default, which may be high.
     * Only the tokens used are billed, so the room costs nothing when unused.
     */
    private static int budget(Route route, int tokens) {
        return route.thinkingLevel().equalsIgnoreCase("MINIMAL")
                ? tokens
                : tokens + THINKING_TOKENS;
    }

    private Route route(Operation operation) {
        return routes.route(operation, AiMode.current());
    }

    @PreDestroy
    void close() {
        if (client != null) client.close();
    }

    @Override
    public Classification classify(List<AssistantMessage> messages) {
        String raw =
                generate(
                        Operation.CLASSIFY,
                        AtlasPrompts.INTENT,
                        messages,
                        4096,
                        ignored -> {},
                        PlanningSchema.intent());
        return JsonMapper.shared()
                .readValue(raw, Classification.class);
    }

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
        return JsonMapper.shared().readValue(raw, Step.class);
    }

    @Override
    public OptionsReply optionsReply(
            String instruction, List<AssistantMessage> messages, int cards) {
        String raw =
                generate(
                        Operation.REPLY,
                        instruction,
                        messages,
                        4096,
                        ignored -> {},
                        PlanningSchema.optionsReply(cards));
        return JsonMapper.shared().readValue(raw, OptionsReply.class);
    }

    @Override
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
        var attempt = stream(operation, route, instruction, contents, outputTokens, onToken, schema);
        if (schema == null
                && attempt.finishReason() == FinishReason.Known.MALFORMED_FUNCTION_CALL
                && attempt.answer().isBlank()) {
            // The model reached for a tool this call does not offer; nothing was streamed yet, so
            // one text-only retry is safe and avoids failing the same turn on every resend.
            log.warn(
                    "Atlas response retried text-only operation={} model={}",
                    operation,
                    route.model());
            attempt =
                    stream(
                            operation,
                            route,
                            instruction + " " + AtlasPrompts.TEXT_ONLY,
                            contents,
                            outputTokens,
                            onToken,
                            null);
        }
        String answer = attempt.answer();
        if (attempt.failure() == Failure.TRUNCATED
                && operation == Operation.COMPACT
                && !answer.isBlank()) {
            // A cut summary still advances memory; rejecting it retries the same block forever.
            log.warn("Atlas response truncated operation={} model={}", operation, route.model());
            String complete = answer.substring(0, Math.max(answer.lastIndexOf("\n"), 0)).strip();
            int last = complete.lastIndexOf('\n');
            if (complete.endsWith(":") && last > 0) complete = complete.substring(0, last).strip();
            return complete.isEmpty() ? answer.strip() : complete;
        }
        if (attempt.failure() != null) {
            log.warn(
                    "Atlas response rejected operation={} model={} finishReason={} blank={}",
                    operation,
                    route.model(),
                    attempt.finishReason(),
                    answer.isBlank());
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        }
        return answer;
    }

    /** One streamed call: the text it produced, how it finished, and why it failed, if it did. */
    private record Attempt(String answer, FinishReason.Known finishReason, Failure failure) {}

    private Attempt stream(
            Operation operation,
            Route route,
            String instruction,
            List<Content> contents,
            int outputTokens,
            Consumer<String> onToken,
            Map<String, ?> schema) {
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
                failure = unfinished(finishReason);
            logUsage(operation, route, start, usage, finishReason, "");
            record(operation, route, start, usage, 0, failure);
        }
        return new Attempt(answer.toString(), finishReason, failure);
    }

    @Override
    public Search search(String query, SupportedLocale locale) {
        var route = route(Operation.SEARCH);
        if (client == null) throw unconfigured(Operation.SEARCH, route);
        var config =
                GenerateContentConfig.builder()
                        .systemInstruction(
                                Content.fromParts(
                                        Part.fromText(AtlasPrompts.localized(AtlasPrompts.SEARCH, locale))))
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
            if (failure == null && text.isBlank()) failure = unfinished(finishReason);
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
                        .limit(AiProvider.SEARCH_SOURCES)
                        .toList();
        String suggestions =
                grounding
                        .flatMap(GroundingMetadata::searchEntryPoint)
                        .flatMap(SearchEntryPoint::renderedContent)
                        .orElse("");
        return new Search(text, sources, suggestions);
    }

    /** Why a reply that did not finish cleanly failed: cut at the token budget, or anything else. */
    private static Failure unfinished(FinishReason.Known finishReason) {
        return finishReason == FinishReason.Known.MAX_TOKENS ? Failure.TRUNCATED : Failure.PROVIDER;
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
                        + " thoughtTokens={} totalTokens={} finishReason={} model={} thinking={}{}",
                operation,
                (System.nanoTime() - start) / 1000000,
                usage == null ? null : usage.promptTokenCount().orElse(null),
                usage == null ? null : usage.candidatesTokenCount().orElse(null),
                usage == null ? null : usage.thoughtsTokenCount().orElse(null),
                usage == null ? null : usage.totalTokenCount().orElse(null),
                finishReason,
                route.model(),
                route.thinkingLevel().isEmpty() ? "default" : route.thinkingLevel(),
                extra);
    }
}
