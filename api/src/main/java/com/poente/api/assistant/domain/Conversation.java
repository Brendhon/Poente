package com.poente.api.assistant.domain;

import java.time.OffsetDateTime;
import java.util.UUID;

public record Conversation(
        UUID id,
        UUID tripId,
        boolean archived,
        OffsetDateTime updatedAt,
        long compactedUntilMessageId) {}
