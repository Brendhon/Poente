package com.poente.api.trips.domain;

import java.util.UUID;

/** Raised when a trip does not exist or is not owned by the requesting user. */
public class TripNotFoundException extends RuntimeException {

    public TripNotFoundException(UUID tripId) {
        super("Trip not found: " + tripId);
    }
}
