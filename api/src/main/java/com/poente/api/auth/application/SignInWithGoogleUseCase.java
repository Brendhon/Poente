package com.poente.api.auth.application;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.InvalidGoogleTokenException;
import com.poente.api.auth.domain.IssuedSessionToken;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.GoogleIdTokenVerifier;
import com.poente.api.auth.domain.port.SessionTokenService;
import org.springframework.stereotype.Service;

/** Verifies a Google ID token, upserts the user record, and mints a Poente session JWT. */
@Service
public class SignInWithGoogleUseCase {

    private final GoogleIdTokenVerifier googleIdTokenVerifier;
    private final AuthUserRepository authUserRepository;
    private final SessionTokenService sessionTokenService;

    public SignInWithGoogleUseCase(
            GoogleIdTokenVerifier googleIdTokenVerifier,
            AuthUserRepository authUserRepository,
            SessionTokenService sessionTokenService) {
        this.googleIdTokenVerifier = googleIdTokenVerifier;
        this.authUserRepository = authUserRepository;
        this.sessionTokenService = sessionTokenService;
    }

    public AuthSessionResult execute(String googleIdToken) {
        GoogleIdentity identity = googleIdTokenVerifier.verify(googleIdToken);
        if (identity.nonce() != null && identity.nonce().startsWith(DeleteAccountUseCase.NONCE_PREFIX)) {
            throw new InvalidGoogleTokenException("Account deletion credentials cannot start a session");
        }
        AuthUser user = authUserRepository.upsertByGoogleIdentity(identity);
        IssuedSessionToken token = sessionTokenService.issue(user);
        return new AuthSessionResult(token, user);
    }
}
