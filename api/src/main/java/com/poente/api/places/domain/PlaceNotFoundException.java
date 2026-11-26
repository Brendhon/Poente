package com.poente.api.places.domain;

/** Raised when the requested place ID does not exist in Google Places. */
public class PlaceNotFoundException extends RuntimeException {

    public PlaceNotFoundException(String message) {
        super(message);
    }
}
