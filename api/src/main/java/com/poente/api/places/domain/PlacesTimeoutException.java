package com.poente.api.places.domain;

/** Raised when an upstream Google Places request exceeds the configured timeout. */
public class PlacesTimeoutException extends RuntimeException {

    public PlacesTimeoutException(String message, Throwable cause) {
        super(message, cause);
    }
}
