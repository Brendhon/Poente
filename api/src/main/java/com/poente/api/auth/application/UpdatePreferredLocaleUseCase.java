package com.poente.api.auth.application;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.auth.domain.InvalidLocaleException;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Validates and persists the authenticated user's preferred interface language. */
@Service
public class UpdatePreferredLocaleUseCase {

    private final AuthUserRepository authUserRepository;

    public UpdatePreferredLocaleUseCase(AuthUserRepository authUserRepository) {
        this.authUserRepository = authUserRepository;
    }

    @Transactional
    public AuthUser execute(AuthPrincipal principal, String rawLocale) {
        SupportedLocale locale = SupportedLocale.fromCode(rawLocale)
                .orElseThrow(() -> new InvalidLocaleException("preferredLocale must be one of: pt-BR, en"));
        return authUserRepository
                .updatePreferredLocale(principal.userId(), locale)
                .orElseThrow(() -> new AuthUserNotFoundException(principal.userId()));
    }
}
