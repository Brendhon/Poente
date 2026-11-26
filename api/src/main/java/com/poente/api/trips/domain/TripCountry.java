package com.poente.api.trips.domain;

import java.util.Locale;
import java.util.Set;

/** Primary trip country: ISO 3166-1 alpha-2 code plus display name. */
public record TripCountry(String code, String name) {

    public static final int NAME_MAX_LENGTH = 100;

    private static final Set<String> ISO_COUNTRY_CODES = Set.of(Locale.getISOCountries());

    public TripCountry {
        if (code == null || !ISO_COUNTRY_CODES.contains(code)) {
            throw new InvalidTripException("country.code must be an uppercase ISO 3166-1 alpha-2 code");
        }
        name = name == null ? "" : name.strip();
        if (name.isEmpty() || name.length() > NAME_MAX_LENGTH) {
            throw new InvalidTripException("country.name must be between 1 and " + NAME_MAX_LENGTH + " characters");
        }
    }
}
