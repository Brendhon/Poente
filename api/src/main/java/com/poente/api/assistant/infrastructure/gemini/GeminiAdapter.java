package com.poente.api.assistant.infrastructure.gemini;

import com.google.genai.Client;
import com.google.genai.types.*;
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

    public String streamReply(
            Operation operation,
            String instruction,
            List<AssistantMessage> messages,
            int outputTokens,
            Consumer<String> onToken) {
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
                        .maxOutputTokens(outputTokens)
                        .build();
        long start = System.nanoTime();
        var answer = new StringBuilder();
        boolean stopped = false;
        GenerateContentResponseUsageMetadata usage = null;
        try (var stream = client.models.generateContentStream(model, contents, config)) {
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
                    stopped = candidate.finishReason().get().knownEnum() == FinishReason.Known.STOP;
            }
        } catch (RuntimeException ex) {
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        } finally {
            LoggerFactory.getLogger(GeminiAdapter.class)
                    .info(
                            "Atlas operation={} elapsedMs={} inputTokens={} outputTokens={}"
                                    + " totalTokens={}",
                            operation,
                            (System.nanoTime() - start) / 1000000,
                            usage == null ? null : usage.promptTokenCount().orElse(null),
                            usage == null ? null : usage.candidatesTokenCount().orElse(null),
                            usage == null ? null : usage.totalTokenCount().orElse(null));
        }
        if (!stopped || answer.toString().isBlank())
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        return answer.toString();
    }
}
