package com.poente.api.auth.domain;

/** Raised when user profile fields violate domain validation constraints. */
public class UserProfileValidationException extends RuntimeException {

    public UserProfileValidationException(String message) {
        super(message);
    }
}
