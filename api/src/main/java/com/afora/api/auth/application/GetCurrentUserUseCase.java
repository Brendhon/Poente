package com.afora.api.auth.application;

import com.afora.api.auth.domain.AuthUser;
import com.afora.api.auth.domain.AuthUserNotFoundException;
import com.afora.api.auth.domain.port.AuthUserRepository;
import com.afora.api.shared.security.AuthPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Resolves the persisted profile for the currently authenticated principal. */
@Service
public class GetCurrentUserUseCase {

    private final AuthUserRepository authUserRepository;

    public GetCurrentUserUseCase(AuthUserRepository authUserRepository) {
        this.authUserRepository = authUserRepository;
    }

    @Transactional(readOnly = true)
    public AuthUser execute(AuthPrincipal principal) {
        return authUserRepository
                .findById(principal.userId())
                .orElseThrow(() -> new AuthUserNotFoundException(principal.userId()));
    }
}
