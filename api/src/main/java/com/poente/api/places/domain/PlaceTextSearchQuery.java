package com.poente.api.places.domain;

public record PlaceTextSearchQuery(String textQuery, GeoCircle locationBias, String includedType) {

    public static final int MAX_QUERY_LENGTH = 200;

    public PlaceTextSearchQuery {
        if (textQuery == null || textQuery.isBlank() || textQuery.strip().length() > MAX_QUERY_LENGTH) {
            throw new InvalidPlaceQueryException("textQuery must be between 1 and 200 characters");
        }
        textQuery = textQuery.strip();
        if (includedType != null && !SearchPlaceTypes.contains(includedType)) {
            throw new InvalidPlaceQueryException("includedType is not supported for text search");
        }
    }
}
