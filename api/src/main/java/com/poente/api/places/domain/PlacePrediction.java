package com.poente.api.places.domain;

import java.util.List;

/** Normalized autocomplete prediction returned by Google Places v1. */
public record PlacePrediction(
        String placeId, String text, String mainText, String secondaryText, List<String> types) {

    public PlacePrediction {
        if (placeId == null || placeId.isBlank()) {
            throw new IllegalArgumentException("placeId must not be blank");
        }
        if ((mainText == null || mainText.isBlank()) && (text == null || text.isBlank())) {
            throw new IllegalArgumentException("prediction text must not be blank");
        }
        types = types == null ? List.of() : List.copyOf(types);
    }
}
