package com.poente.api.trips.domain;

import java.util.Arrays;
import java.util.Locale;

/** High-level composition of the travel party for a trip. */
public enum GroupComposition {
    SOLO("solo"),
    COUPLE("couple"),
    FAMILY_WITH_KIDS("family_with_kids"),
    FRIENDS("friends"),
    GROUP("group");

    private final String code;

    GroupComposition(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static GroupComposition fromCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidTripException("groupComposition must not be blank");
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(value -> value.code.equals(normalized))
                .findFirst()
                .orElseThrow(() -> new InvalidTripException("Unsupported groupComposition value: " + raw));
    }
}
