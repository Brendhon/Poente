package com.poente.api.places.domain;

import java.util.List;

public record PlaceNearbySearchQuery(
        GeoCircle locationRestriction, List<String> includedPrimaryTypes, RankPreference rankPreference) {

    public static final int MAX_PRIMARY_TYPES = 50;

    public enum RankPreference {
        DISTANCE,
        POPULARITY
    }

    public PlaceNearbySearchQuery {
        if (locationRestriction == null || rankPreference == null) {
            throw new InvalidPlaceQueryException("locationRestriction and rankPreference are required");
        }
        if (includedPrimaryTypes == null) {
            includedPrimaryTypes = List.of();
        }
        if (includedPrimaryTypes.size() > MAX_PRIMARY_TYPES
                || includedPrimaryTypes.stream().anyMatch(
                        type -> !SearchPlaceTypes.contains(type))) {
            throw new InvalidPlaceQueryException("includedPrimaryTypes contains invalid place types");
        }
        includedPrimaryTypes = List.copyOf(includedPrimaryTypes);
    }
}
