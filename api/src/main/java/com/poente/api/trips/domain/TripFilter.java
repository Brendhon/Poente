package com.poente.api.trips.domain;

import java.util.Arrays;
import java.util.Locale;

/** Dashboard listing filter; every value except ALL selects one derived {@link TripStatus}. */
public enum TripFilter {
    ALL,
    ACTIVE,
    FUTURE,
    PAST;

    /** Parses the lowercase wire value (e.g. {@code "active"}). */
    public static TripFilter fromValue(String value) {
        return Arrays.stream(values())
                .filter(filter -> filter.name().toLowerCase(Locale.ROOT).equals(value))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unknown trip filter: " + value));
    }
}
