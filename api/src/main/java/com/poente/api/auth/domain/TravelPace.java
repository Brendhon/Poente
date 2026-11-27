package com.poente.api.auth.domain;

import java.util.Arrays;
import java.util.Locale;

/** Preferred daily activity rhythm used as a default for trip planning and AI suggestions. */
public enum TravelPace {
    RELAXED("relaxed"),
    BALANCED("balanced"),
    INTENSE("intense");

    private final String code;

    TravelPace(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static TravelPace fromCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new UserProfileValidationException("preferredPace must not be blank");
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(value -> value.code.equals(normalized))
                .findFirst()
                .orElseThrow(() -> new UserProfileValidationException(
                        "Unsupported preferredPace value: " + raw));
    }
}
