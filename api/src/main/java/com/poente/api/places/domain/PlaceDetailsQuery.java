package com.poente.api.places.domain;

import com.poente.api.shared.i18n.SupportedLocale;
import java.util.Objects;
import java.util.regex.Pattern;

/** Validated query parameters for fetching normalized details of a Google Place. */
public record PlaceDetailsQuery(String placeId, String sessionToken, SupportedLocale locale) {

    public static final int MAX_PLACE_ID_LENGTH = 256;
    private static final Pattern PLACE_ID_PATTERN = Pattern.compile("^[A-Za-z0-9._-]+$");

    public PlaceDetailsQuery(String placeId, String sessionToken) {
        this(placeId, sessionToken, SupportedLocale.defaultLocale());
    }

    public PlaceDetailsQuery {
        Objects.requireNonNull(locale, "locale is required");
        if (placeId == null) {
            throw new InvalidPlaceQueryException("placeId is required");
        }
        String trimmedId = placeId.trim();
        if (trimmedId.isEmpty()
                || trimmedId.length() > MAX_PLACE_ID_LENGTH
                || !PLACE_ID_PATTERN.matcher(trimmedId).matches()) {
            throw new InvalidPlaceQueryException("placeId format is invalid");
        }
        placeId = trimmedId;
        sessionToken = PlaceAutocompleteQuery.normalizeSessionToken(sessionToken);
    }
}
