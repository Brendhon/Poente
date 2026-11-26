package com.poente.api.auth.application;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.IssuedSessionToken;
import java.util.Objects;

/** Output of a successful sign-in flow containing the minted session token and user profile. */
public record AuthSessionResult(IssuedSessionToken token, AuthUser user) {

    public AuthSessionResult {
        Objects.requireNonNull(token, "token must not be null");
        Objects.requireNonNull(user, "user must not be null");
    }
}
