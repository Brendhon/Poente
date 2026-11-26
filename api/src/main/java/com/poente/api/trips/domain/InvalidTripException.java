package com.poente.api.trips.domain;

/** Raised when trip data violates a domain invariant. */
public class InvalidTripException extends RuntimeException {

    public InvalidTripException(String message) {
        super(message);
    }
}
