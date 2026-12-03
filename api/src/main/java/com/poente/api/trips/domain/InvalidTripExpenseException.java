package com.poente.api.trips.domain;

/** Raised when trip expense data violates a domain invariant. */
public class InvalidTripExpenseException extends RuntimeException {

    public InvalidTripExpenseException(String message) {
        super(message);
    }
}
