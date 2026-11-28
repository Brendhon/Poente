package com.poente.api.auth.domain;

public class AccountDeletionException extends RuntimeException {

    public enum Reason {
        REAUTH_REQUIRED,
        GOOGLE_ACCOUNT_MISMATCH,
        FAILED
    }

    private final Reason reason;

    public AccountDeletionException(Reason reason) {
        this(reason, null);
    }

    public AccountDeletionException(Reason reason, Throwable cause) {
        super(reason.name(), cause);
        this.reason = reason;
    }

    public Reason reason() {
        return reason;
    }
}
