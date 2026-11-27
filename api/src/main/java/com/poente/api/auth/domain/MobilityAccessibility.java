package com.poente.api.auth.domain;

import java.util.Arrays;
import java.util.Locale;

/** Structured mobility or accessibility requirement for itinerary pacing and place selection. */
public enum MobilityAccessibility {
    NONE("none"),
    LIMITED_WALKING("limited_walking"),
    WHEELCHAIR("wheelchair"),
    STROLLER("stroller"),
    OTHER("other");

    private final String code;

    MobilityAccessibility(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static MobilityAccessibility fromCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new UserProfileValidationException("mobilityAccessibility must not be blank");
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(value -> value.code.equals(normalized))
                .findFirst()
                .orElseThrow(() -> new UserProfileValidationException(
                        "Unsupported mobilityAccessibility value: " + raw));
    }
}
