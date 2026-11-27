package com.poente.api.trips.domain;

/** Raised when narrowing trip dates would orphan existing activities outside the new range. */
public class TripDatesConflictWithActivitiesException extends RuntimeException {

    private final long affectedActivitiesCount;

    public TripDatesConflictWithActivitiesException(long affectedActivitiesCount) {
        super("Trip date range conflicts with " + affectedActivitiesCount + " existing activities");
        this.affectedActivitiesCount = affectedActivitiesCount;
    }

    public long affectedActivitiesCount() {
        return affectedActivitiesCount;
    }
}
