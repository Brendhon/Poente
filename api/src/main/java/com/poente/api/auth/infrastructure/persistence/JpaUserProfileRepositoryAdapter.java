package com.poente.api.auth.infrastructure.persistence;

import com.poente.api.auth.domain.UserProfile;
import com.poente.api.auth.domain.port.UserProfileRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JpaUserProfileRepositoryAdapter implements UserProfileRepository {

    private final SpringDataUserProfileRepository jpaRepository;

    public JpaUserProfileRepositoryAdapter(SpringDataUserProfileRepository jpaRepository) {
        this.jpaRepository = jpaRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<UserProfile> findByUserId(UUID userId) {
        return jpaRepository.findById(userId).map(UserProfileEntity::toDomain);
    }

    @Override
    @Transactional
    public UserProfile save(UserProfile profile) {
        UserProfileEntity saved = jpaRepository.save(UserProfileEntity.fromDomain(profile));
        return saved.toDomain();
    }
}
