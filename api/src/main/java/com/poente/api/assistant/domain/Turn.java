package com.poente.api.assistant.domain;

import java.time.OffsetDateTime;
import java.util.UUID;

public record Turn(
        long id,
        UUID clientMessageId,
        String question,
        String answer,
        String status,
        OffsetDateTime createdAt) {}
