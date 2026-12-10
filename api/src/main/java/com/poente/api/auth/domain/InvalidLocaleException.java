package com.poente.api.auth.domain;

/** Raised when a caller supplies an unsupported preferred locale code. */
public class InvalidLocaleException extends RuntimeException {

    public InvalidLocaleException(String message) {
        super(message);
    }
}
