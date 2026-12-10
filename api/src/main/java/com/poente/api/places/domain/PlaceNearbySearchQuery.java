package com.poente.api.places.domain;

import com.poente.api.shared.i18n.SupportedLocale;
import java.util.List;
import java.util.Objects;

public record PlaceNearbySearchQuery(
        GeoCircle locationRestriction, List<String> includedPrimaryTypes, RankPreference rankPreference, SupportedLocale locale) {

    public static final int MAX_PRIMARY_TYPES = 50;

    public enum RankPreference {
        DISTANCE,
        POPULARITY
    }

    public PlaceNearbySearchQuery(GeoCircle locationRestriction, List<String> includedPrimaryTypes, RankPreference rankPreference) {
        this(locationRestriction, includedPrimaryTypes, rankPreference, SupportedLocale.defaultLocale());
    }

    public PlaceNearbySearchQuery {
        Objects.requireNonNull(locale, "locale is required");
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
