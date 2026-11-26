package com.poente.api.auth.domain;

import java.util.UUID;

/** Raised when an authenticated principal no longer maps to a persisted user record. */
public class AuthUserNotFoundException extends RuntimeException {

    public AuthUserNotFoundException(UUID userId) {
        super("Authenticated user not found: " + userId);
    }
}
