package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.PlaceSearchResult;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

public record PlaceSearchResponse(List<Result> places) {

    public record Result(
            @Schema(example = "ChIJgZT1kQG1j4AR81kSkH72WQA") String placeId,
            @Schema(example = "Museu Nacional do Prado") String displayName,
            @Schema(example = "C. de Ruiz de Alarcón, 23, Madrid", nullable = true)
                    String formattedAddress) {}

    static PlaceSearchResponse from(List<PlaceSearchResult> places) {
        return new PlaceSearchResponse(places.stream()
                .map(place -> new Result(place.placeId(), place.displayName(), place.formattedAddress()))
                .toList());
    }
}
