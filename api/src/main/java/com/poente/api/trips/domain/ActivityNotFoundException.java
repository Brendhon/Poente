package com.poente.api.trips.domain;

import java.util.UUID;

/** Raised when an activity does not exist within the requested owned trip. */
public class ActivityNotFoundException extends RuntimeException {

    public ActivityNotFoundException(UUID activityId) {
        super("Activity not found: " + activityId);
    }
}
