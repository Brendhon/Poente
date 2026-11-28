package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.PlaceTextSearchQuery;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PlaceTextSearchRequest(
        @Schema(example = "cafés perto do Museu do Prado")
                @NotBlank @Size(max = PlaceTextSearchQuery.MAX_QUERY_LENGTH) String textQuery,
        @Valid PlaceCircleRequest locationBias,
        @Schema(example = "cafe") String includedType) {

    PlaceTextSearchQuery toQuery() {
        return new PlaceTextSearchQuery(
                textQuery, locationBias == null ? null : locationBias.toDomain(), includedType);
    }
}
