package com.poente.api.auth.domain.port;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import java.util.Optional;
import java.util.UUID;

/** Outbound persistence port for user records owned by the auth bounded context. */
public interface AuthUserRepository {

    AuthUser upsertByGoogleIdentity(GoogleIdentity identity);

    Optional<AuthUser> findById(UUID userId);

    boolean existsById(UUID userId);

    boolean saveDeletionChallenge(UUID userId, String nonce);

    boolean deleteWithChallenge(UUID userId, String googleSub, String nonce);
}
