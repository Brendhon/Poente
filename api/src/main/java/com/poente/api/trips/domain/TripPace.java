package com.poente.api.trips.domain;

import java.util.Arrays;
import java.util.Locale;

/** Trip-specific daily activity rhythm overriding the user's default pace when set. */
public enum TripPace {
    RELAXED("relaxed"),
    BALANCED("balanced"),
    INTENSE("intense");

    private final String code;

    TripPace(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static TripPace fromCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidTripException("pace must not be blank");
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(value -> value.code.equals(normalized))
                .findFirst()
                .orElseThrow(() -> new InvalidTripException("Unsupported pace value: " + raw));
    }
}
