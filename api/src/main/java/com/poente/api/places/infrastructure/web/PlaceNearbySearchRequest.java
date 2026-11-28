package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.InvalidPlaceQueryException;
import com.poente.api.places.domain.PlaceNearbySearchQuery;
import com.poente.api.places.domain.PlaceNearbySearchQuery.RankPreference;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record PlaceNearbySearchRequest(
        @NotNull @Valid PlaceCircleRequest locationRestriction,
        @Schema(example = "[\"restaurant\", \"cafe\"]")
                @Size(max = PlaceNearbySearchQuery.MAX_PRIMARY_TYPES) List<String> includedPrimaryTypes,
        @Schema(allowableValues = {"DISTANCE", "POPULARITY"}) @NotNull String rankPreference) {

    PlaceNearbySearchQuery toQuery() {
        RankPreference rank;
        try {
            rank = RankPreference.valueOf(rankPreference);
        } catch (IllegalArgumentException ex) {
            throw new InvalidPlaceQueryException("rankPreference must be DISTANCE or POPULARITY");
        }
        return new PlaceNearbySearchQuery(locationRestriction.toDomain(), includedPrimaryTypes, rank);
    }
}
