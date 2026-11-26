package com.poente.api.auth.domain.port;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.IssuedSessionToken;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.Optional;

/** Outbound port issuing and validating signed Poente session JWTs. */
public interface SessionTokenService {

    IssuedSessionToken issue(AuthUser user);

    Optional<AuthPrincipal> verify(String token);
}
