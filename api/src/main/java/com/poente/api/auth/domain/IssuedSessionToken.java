package com.poente.api.auth.domain;

import java.time.Instant;
import java.util.Objects;

/** Signed Poente session JWT and its expiration timestamp. */
public record IssuedSessionToken(String accessToken, Instant expiresAt) {

    public IssuedSessionToken {
        if (accessToken == null || accessToken.isBlank()) {
            throw new IllegalArgumentException("accessToken must not be blank");
        }
        Objects.requireNonNull(expiresAt, "expiresAt must not be null");
    }
}
