package com.poente.api.auth.infrastructure.persistence;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.shared.i18n.SupportedLocale;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JpaAuthUserRepositoryAdapter implements AuthUserRepository {

    private final SpringDataAuthUserRepository jpaRepository;
    private final Clock clock;

    public JpaAuthUserRepositoryAdapter(SpringDataAuthUserRepository jpaRepository, Clock clock) {
        this.jpaRepository = jpaRepository;
        this.clock = clock;
    }

    @Override
    @Transactional
    public AuthUser upsertByGoogleIdentity(GoogleIdentity identity) {
        Instant now = Instant.now(clock);
        AuthUserEntity saved = jpaRepository.upsert(
                UUID.randomUUID(),
                identity.googleSub(),
                identity.email(),
                identity.name(),
                identity.pictureUrl(),
                now);
        return saved.toDomain();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<AuthUser> findById(UUID userId) {
        return jpaRepository.findById(userId).map(AuthUserEntity::toDomain);
    }

    @Override
    @Transactional
    public Optional<AuthUser> updatePreferredLocale(UUID userId, SupportedLocale preferredLocale) {
        return jpaRepository
                .updatePreferredLocale(userId, preferredLocale.code(), Instant.now(clock))
                .map(AuthUserEntity::toDomain);
    }

    @Override
    public boolean existsById(UUID userId) {
        return jpaRepository.existsById(userId);
    }

    @Override
    @Transactional
    public boolean saveDeletionChallenge(UUID userId, String nonce) {
        return jpaRepository.saveDeletionChallenge(userId, nonce) == 1;
    }

    @Override
    @Transactional
    public boolean deleteWithChallenge(UUID userId, String googleSub, String nonce) {
        return jpaRepository.deleteWithChallenge(userId, googleSub, nonce) == 1;
    }
}
