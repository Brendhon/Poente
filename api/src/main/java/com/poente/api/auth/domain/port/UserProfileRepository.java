package com.poente.api.auth.domain.port;

import com.poente.api.auth.domain.UserProfile;
import java.util.Optional;
import java.util.UUID;

/** Outbound persistence port for user-owned personalization profiles. */
public interface UserProfileRepository {

    Optional<UserProfile> findByUserId(UUID userId);

    UserProfile save(UserProfile profile);
}
