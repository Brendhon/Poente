package com.poente.api.assistant.application.port;

import com.poente.api.assistant.domain.*;
import java.util.*;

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
            java.time.OffsetDateTime createdAt,
            List<tools.jackson.databind.JsonNode> blocks) {}

    record Reservation(Turn turn, boolean fresh) {}

    record Memory(String compactedSummary, long compactedUntilMessageId) {}

    Optional<Conversation> active(UUID owner, UUID trip);

    Page<Conversation> list(UUID owner, UUID trip, int page, int size);

    Conversation create(UUID owner, UUID trip);

    void linkCreatedTrip(UUID owner, UUID id, UUID trip);

    Conversation owned(UUID owner, UUID id, boolean lock);

    History history(UUID owner, UUID id, int page, int size);

    Reservation reserve(UUID owner, UUID id, UUID key, String question);

    boolean finish(long turn, String answer);

    Memory memory(UUID owner, UUID id);

    List<Turn> recent(UUID id, long cursor, int limit);

    boolean claimCompaction(UUID owner, UUID id, long cursor, UUID lease, boolean manual);

    void releaseCompaction(UUID id, UUID lease);

    void updateMemory(UUID owner, UUID id, UUID lease, long newCursor, String summary);
}
