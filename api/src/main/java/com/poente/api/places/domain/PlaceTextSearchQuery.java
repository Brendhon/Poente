package com.poente.api.places.domain;

import com.poente.api.shared.i18n.SupportedLocale;
import java.util.Objects;

public record PlaceTextSearchQuery(String textQuery, GeoCircle locationBias, String includedType, SupportedLocale locale) {

    public static final int MAX_QUERY_LENGTH = 200;

    public PlaceTextSearchQuery(String textQuery, GeoCircle locationBias, String includedType) {
        this(textQuery, locationBias, includedType, SupportedLocale.defaultLocale());
    }

    public PlaceTextSearchQuery {
        Objects.requireNonNull(locale, "locale is required");
        if (textQuery == null || textQuery.isBlank() || textQuery.strip().length() > MAX_QUERY_LENGTH) {
            throw new InvalidPlaceQueryException("textQuery must be between 1 and 200 characters");
        }
        textQuery = textQuery.strip();
        if (includedType != null && !SearchPlaceTypes.contains(includedType)) {
            throw new InvalidPlaceQueryException("includedType is not supported for text search");
        }
    }
}
