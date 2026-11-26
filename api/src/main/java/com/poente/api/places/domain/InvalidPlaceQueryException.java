package com.poente.api.places.domain;

/** Raised when a place search or lookup query violates domain constraints. */
public class InvalidPlaceQueryException extends RuntimeException {

    public InvalidPlaceQueryException(String message) {
        super(message);
    }
}
