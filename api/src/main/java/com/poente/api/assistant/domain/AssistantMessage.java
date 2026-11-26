package com.poente.api.assistant.domain;

import java.time.Instant;
import java.util.Objects;

/** Pure domain message exchanged in a trip planning conversation. */
public record AssistantMessage(Role role, String content, Instant createdAt) {

    public enum Role {
        USER,
        ASSISTANT,
        SYSTEM
    }

    public AssistantMessage {
        Objects.requireNonNull(role, "role must not be null");
        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException("content must not be blank");
        }
        Objects.requireNonNull(createdAt, "createdAt must not be null");
    }
}
