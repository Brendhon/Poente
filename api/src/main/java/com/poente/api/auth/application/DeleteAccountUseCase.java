package com.poente.api.auth.application;

import com.poente.api.auth.domain.AccountDeletionException;
import com.poente.api.auth.domain.AccountDeletionException.Reason;
import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.InvalidGoogleTokenException;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.GoogleIdTokenVerifier;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionException;

@Service
public class DeleteAccountUseCase {

    static final String NONCE_PREFIX = "account-deletion-";

    private final AuthUserRepository users;
    private final GoogleIdTokenVerifier verifier;

    public DeleteAccountUseCase(AuthUserRepository users, GoogleIdTokenVerifier verifier) {
        this.users = users;
        this.verifier = verifier;
    }

    public String createChallenge(AuthPrincipal principal) {
        UUID userId = principal.userId();
        String nonce = NONCE_PREFIX + UUID.randomUUID();
        try {
            if (!users.saveDeletionChallenge(userId, nonce)) {
                throw new AuthUserNotFoundException(userId);
            }
        } catch (DataAccessException | TransactionException ex) {
            throw new AccountDeletionException(Reason.FAILED, ex);
        }
        return nonce;
    }

    public void execute(AuthPrincipal principal, String idToken) {
        UUID userId = principal.userId();
        GoogleIdentity identity;
        try {
            identity = verifier.verify(idToken);
        } catch (InvalidGoogleTokenException ex) {
            throw new AccountDeletionException(Reason.REAUTH_REQUIRED);
        }

        try {
            AuthUser user = users.findById(userId).orElseThrow(() -> new AuthUserNotFoundException(userId));
            if (!user.googleSub().equals(identity.googleSub())) {
                throw new AccountDeletionException(Reason.GOOGLE_ACCOUNT_MISMATCH);
            }
            if (identity.nonce() == null || !identity.nonce().startsWith(NONCE_PREFIX)) {
                throw new AccountDeletionException(Reason.REAUTH_REQUIRED);
            }
            if (!users.deleteWithChallenge(userId, identity.googleSub(), identity.nonce())) {
                if (!users.existsById(userId)) {
                    throw new AuthUserNotFoundException(userId);
                }
                throw new AccountDeletionException(Reason.REAUTH_REQUIRED);
            }
        } catch (DataAccessException | TransactionException ex) {
            throw new AccountDeletionException(Reason.FAILED, ex);
        }
    }
}
