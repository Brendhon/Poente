package com.afora.api.auth.domain.port;

import com.afora.api.auth.domain.AuthUser;
import com.afora.api.auth.domain.IssuedSessionToken;
import com.afora.api.shared.security.AuthPrincipal;
import java.util.Optional;

/** Outbound port issuing and validating signed Afora session JWTs. */
public interface SessionTokenService {

    IssuedSessionToken issue(AuthUser user);

    Optional<AuthPrincipal> verify(String token);
}
