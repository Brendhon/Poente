package com.poente.api.trips.domain;

import java.util.Arrays;
import java.util.Locale;

/** Target spending tier for a trip's accommodations, dining, and activities. */
public enum BudgetTier {
    BUDGET("budget"),
    MODERATE("moderate"),
    COMFORT("comfort"),
    LUXURY("luxury");

    private final String code;

    BudgetTier(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static BudgetTier fromCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidTripException("budgetTier must not be blank");
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(value -> value.code.equals(normalized))
                .findFirst()
                .orElseThrow(() -> new InvalidTripException("Unsupported budgetTier value: " + raw));
    }
}
