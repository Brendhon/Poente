package com.poente.api.assistant.domain;

public class ConversationFailure extends RuntimeException {
    public enum Reason {
        NOT_FOUND,
        CONFLICT,
        PROVIDER_UNAVAILABLE
    }

    private final Reason reason;

    public ConversationFailure(Reason reason) {
        super(reason.name());
        this.reason = reason;
    }

    public Reason reason() {
        return reason;
    }
}
