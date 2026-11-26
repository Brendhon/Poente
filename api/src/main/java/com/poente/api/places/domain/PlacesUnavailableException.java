package com.poente.api.places.domain;

/** Raised when Google Places is unconfigured or fails due to an upstream error. */
public class PlacesUnavailableException extends RuntimeException {

    public PlacesUnavailableException(String message) {
        super(message);
    }

    public PlacesUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
