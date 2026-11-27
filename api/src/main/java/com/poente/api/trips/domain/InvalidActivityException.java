package com.poente.api.trips.domain;

/** Raised when activity data violates a domain invariant. */
public class InvalidActivityException extends RuntimeException {

    public InvalidActivityException(String message) {
        super(message);
    }
}
