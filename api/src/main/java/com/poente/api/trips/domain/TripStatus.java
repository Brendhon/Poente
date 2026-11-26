package com.poente.api.trips.domain;

import java.time.LocalDate;
import java.util.Objects;

/** Trip status derived from the trip's inclusive date range relative to a reference date. */
public enum TripStatus {
    PAST,
    ACTIVE,
    FUTURE;

    public static TripStatus of(LocalDate startDate, LocalDate endDate, LocalDate today) {
        Objects.requireNonNull(startDate, "startDate must not be null");
        Objects.requireNonNull(endDate, "endDate must not be null");
        Objects.requireNonNull(today, "today must not be null");
        if (today.isBefore(startDate)) {
            return FUTURE;
        }
        if (today.isAfter(endDate)) {
            return PAST;
        }
        return ACTIVE;
    }
}
