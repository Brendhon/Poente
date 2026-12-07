package com.poente.api.auth.domain;

import com.poente.api.shared.i18n.SupportedLocale;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Authenticated Poente user provisioned automatically from Google Sign-In. */
public record AuthUser(
        UUID id,
        String googleSub,
        String email,
        String name,
        String pictureUrl,
        SupportedLocale preferredLocale,
        Instant createdAt,
        Instant updatedAt) {

    public AuthUser {
        Objects.requireNonNull(id, "id must not be null");
        if (googleSub == null || googleSub.isBlank()) {
            throw new IllegalArgumentException("googleSub must not be blank");
        }
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("email must not be blank");
        }
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("name must not be blank");
        }
        Objects.requireNonNull(createdAt, "createdAt must not be null");
        Objects.requireNonNull(updatedAt, "updatedAt must not be null");
    }
}
