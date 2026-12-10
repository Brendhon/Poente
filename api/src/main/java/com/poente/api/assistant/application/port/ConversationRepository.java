package com.poente.api.assistant.application.port;

import com.poente.api.assistant.domain.*;
import com.poente.api.shared.i18n.SupportedLocale;
import java.time.OffsetDateTime;
import java.util.*;
import tools.jackson.databind.JsonNode;

public interface ConversationRepository {
    record Page<T>(List<T> items, long total, int page, int size) {}

    record History(
            List<HistoryTurn> items,
            long total,
            int page,
            int size,
            long compactedUntilMessageId) {}

    record HistoryTurn(
            long id,
            UUID clientMessageId,
            String question,
            String answer,
            String status,
            OffsetDateTime createdAt,
            List<JsonNode> blocks) {}

    record Reservation(Turn turn, boolean fresh) {}

    /** An archived conversation with its first traveler question as {@code preview}. */
    record ArchivedConversation(
            UUID id,
            UUID tripId,
            OffsetDateTime updatedAt,
            String preview,
            long messageCount) {}

    record Memory(String compactedSummary, long compactedUntilMessageId) {}

    /**
     * A recorded provider call with its turn: {@code messageId} and {@code status} are {@code null}
     * for a manual compaction, which belongs to no turn.
     */
    record UsageRow(
            Long messageId,
            String status,
            OffsetDateTime createdAt,
            UsageMeter.Usage usage) {}

    Optional<Conversation> active(UUID owner, UUID trip);

    /** Archived conversations of a scope that have at least one message, newest first. */
    Page<ArchivedConversation> archived(UUID owner, UUID trip, int page, int size);

    Conversation create(UUID owner, UUID trip);

    void linkCreatedTrip(UUID owner, UUID id, UUID trip);

    /** Requires the conversation lock held by the decision that just linked the created trip. */
    void appendItineraryOffer(UUID id, JsonNode offer, SupportedLocale locale);

    Conversation owned(UUID owner, UUID id, boolean lock);

    History history(UUID owner, UUID id, int page, int size);

    Reservation reserve(UUID owner, UUID id, UUID key, String question);

    default boolean finish(long turn, String answer) {
        return finish(turn, answer, null);
    }

    boolean finish(long turn, String answer, SupportedLocale locale);

    /** Reads a completed turn owned by the caller. Legacy turns have an empty locale. */
    Optional<SupportedLocale> replyLocale(UUID owner, UUID conversation, long turn);

    Memory memory(UUID owner, UUID id);

    List<Turn> recent(UUID id, long cursor, int limit);

    /** The newest {@code limit} completed turns after {@code cursor}, oldest first. */
    List<Turn> latest(UUID id, long cursor, int limit);

    boolean claimCompaction(UUID owner, UUID id, long cursor, UUID lease, boolean manual);

    void releaseCompaction(UUID id, UUID lease);

    void updateMemory(UUID owner, UUID id, UUID lease, long newCursor, String summary);

    /** Stores the calls of one turn, or of a manual compaction when {@code turn} is null. */
    void recordUsage(UUID id, Long turn, List<UsageMeter.Usage> calls);

    /** Every recorded call of an owned conversation, newest turn first. */
    List<UsageRow> usage(UUID owner, UUID id);
}
