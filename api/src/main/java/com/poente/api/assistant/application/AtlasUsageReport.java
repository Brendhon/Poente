package com.poente.api.assistant.application;

import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.ConversationRepository;
import com.poente.api.assistant.application.port.ConversationRepository.UsageRow;
import com.poente.api.assistant.application.port.UsageMeter.Failure;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Service;

/** Builds a conversation's usage details, pricing each call with the rate valid when it ran. */
@Service
@EnableConfigurationProperties(AtlasRates.class)
public class AtlasUsageReport {
    /**
     * What Atlas consumed in one conversation. Every {@code estimatedCostUsd} is an estimate from
     * the configured rates and is null when a call has no rate for its model or searches.
     */
    public record ConversationUsage(Totals totals, List<TurnUsage> turns) {}

    /** Sums over every recorded call; {@code models} lists distinct models in first-use order. */
    public record Totals(
            long inputTokens,
            long outputTokens,
            long reasoningTokens,
            long searches,
            long latencyMs,
            BigDecimal estimatedCostUsd,
            List<String> models) {}

    /**
     * The calls of one turn, or of one manual compaction ({@code messageId} and {@code status}
     * null). {@code failure} is the first category among the calls, so a completed turn can carry
     * INVALID_PLAN or a failed search.
     */
    public record TurnUsage(
            Long messageId,
            String status,
            OffsetDateTime createdAt,
            Failure failure,
            long latencyMs,
            BigDecimal estimatedCostUsd,
            List<OperationUsage> operations) {}

    /** One provider call. */
    public record OperationUsage(
            AiProvider.Operation operation,
            String model,
            Integer inputTokens,
            Integer outputTokens,
            Integer reasoningTokens,
            long latencyMs,
            int searches,
            Failure failure,
            BigDecimal estimatedCostUsd) {}

    private final ConversationRepository store;
    private final AtlasRates rates;

    public AtlasUsageReport(ConversationRepository store, AtlasRates rates) {
        this.store = store;
        this.rates = rates;
    }

    public ConversationUsage report(UUID owner, UUID id) {
        // Groups keep first-call order; each manual compaction (null turn) stands alone.
        var groups = new ArrayList<List<UsageRow>>();
        var byTurn = new HashMap<Long, List<UsageRow>>();
        for (var row : store.usage(owner, id)) {
            var group =
                    row.messageId() == null
                            ? null
                            : byTurn.computeIfAbsent(row.messageId(), k -> new ArrayList<>());
            if (group == null || group.isEmpty()) {
                if (group == null) group = new ArrayList<>();
                groups.add(group);
            }
            group.add(row);
        }
        var turns = new ArrayList<TurnUsage>();
        var models = new LinkedHashSet<String>();
        long in = 0, out = 0, reasoning = 0, searches = 0, latency = 0;
        BigDecimal total = BigDecimal.ZERO;
        for (var group : groups) {
            var operations = new ArrayList<OperationUsage>();
            BigDecimal turnCost = BigDecimal.ZERO;
            long turnLatency = 0;
            Failure failure = null;
            for (var row : group) {
                var u = row.usage();
                BigDecimal cost = rates.estimate(u, row.createdAt().toInstant());
                operations.add(
                        new OperationUsage(
                                u.operation(),
                                u.model(),
                                u.inputTokens(),
                                u.outputTokens(),
                                u.reasoningTokens(),
                                u.latencyMs(),
                                u.searches(),
                                u.failure(),
                                cost));
                turnCost = cost == null || turnCost == null ? null : turnCost.add(cost);
                turnLatency += u.latencyMs();
                if (failure == null) failure = u.failure();
                models.add(u.model());
                in += value(u.inputTokens());
                out += value(u.outputTokens());
                reasoning += value(u.reasoningTokens());
                searches += u.searches();
            }
            latency += turnLatency;
            total = turnCost == null || total == null ? null : total.add(turnCost);
            var first = group.getFirst();
            turns.add(
                    new TurnUsage(
                            first.messageId(),
                            first.status(),
                            first.createdAt(),
                            failure,
                            turnLatency,
                            turnCost,
                            operations));
        }
        return new ConversationUsage(
                new Totals(
                        in,
                        out,
                        reasoning,
                        searches,
                        latency,
                        total,
                        List.copyOf(models)),
                turns.reversed());
    }

    private static long value(Integer count) {
        return count == null ? 0 : count;
    }
}
