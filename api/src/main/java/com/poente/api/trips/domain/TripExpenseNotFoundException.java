package com.poente.api.trips.domain;

import java.util.UUID;

/** Raised when a trip expense does not exist within the requested owned trip. */
public class TripExpenseNotFoundException extends RuntimeException {

    public TripExpenseNotFoundException(UUID expenseId) {
        super("Trip expense not found: " + expenseId);
    }
}
