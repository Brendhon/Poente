package com.poente.api.auth.domain;

/** Raised when a supplied Google ID token fails signature, claim, or audience verification. */
public class InvalidGoogleTokenException extends RuntimeException {

    public InvalidGoogleTokenException(String message) {
        super(message);
    }

    public InvalidGoogleTokenException(String message, Throwable cause) {
        super(message, cause);
    }
}
