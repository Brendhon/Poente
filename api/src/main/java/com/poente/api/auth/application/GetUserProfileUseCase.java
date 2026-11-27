package com.poente.api.auth.application;

import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.auth.domain.UserProfile;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.UserProfileRepository;
import com.poente.api.shared.security.AuthPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Loads the authenticated user's profile or clean defaults when not yet persisted. */
@Service
public class GetUserProfileUseCase {

    private final AuthUserRepository authUserRepository;
    private final UserProfileRepository userProfileRepository;

    public GetUserProfileUseCase(
            AuthUserRepository authUserRepository, UserProfileRepository userProfileRepository) {
        this.authUserRepository = authUserRepository;
        this.userProfileRepository = userProfileRepository;
    }

    @Transactional(readOnly = true)
    public UserProfile execute(AuthPrincipal principal) {
        authUserRepository
                .findById(principal.userId())
                .orElseThrow(() -> new AuthUserNotFoundException(principal.userId()));
        return userProfileRepository
                .findByUserId(principal.userId())
                .orElseGet(() -> UserProfile.empty(principal.userId()));
    }
}
