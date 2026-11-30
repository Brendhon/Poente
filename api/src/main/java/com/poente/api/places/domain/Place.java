package com.poente.api.places.domain;

import java.util.List;

/** Normalized place snapshot suitable for activity metadata and trip planning. */
public record Place(
        String placeId,
        String displayName,
        String formattedAddress,
        Double latitude,
        Double longitude,
        String primaryType,
        List<String> types,
        Double rating,
        Integer userRatingCount,
        List<String> weekdayDescriptions,
        String priceLevel,
        PlacePriceRange priceRange,
        String websiteUri,
        String internationalPhoneNumber,
        String googleMapsUri,
        List<PlacePhoto> photos) {

    public Place {
        if (placeId == null || placeId.isBlank()) {
            throw new IllegalArgumentException("placeId must not be blank");
        }
        if (displayName == null || displayName.isBlank()) {
            throw new IllegalArgumentException("displayName must not be blank");
        }
        types = types == null ? List.of() : List.copyOf(types);
        weekdayDescriptions = weekdayDescriptions == null ? List.of() : List.copyOf(weekdayDescriptions);
        photos = photos == null ? List.of() : List.copyOf(photos);
    }
}
