package com.poente.api.trips.domain;

public class TravelerNotFoundException extends RuntimeException {
    public TravelerNotFoundException() {
        super("Traveler not found");
    }
}
