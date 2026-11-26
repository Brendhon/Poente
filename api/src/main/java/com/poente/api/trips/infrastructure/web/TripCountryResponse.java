package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.TripCountry;
import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Primary trip country")
public record TripCountryResponse(
        @Schema(example = "PT", description = "ISO 3166-1 alpha-2 country code") String code,
        @Schema(example = "Portugal", description = "Country display name") String name) {

    static TripCountryResponse from(TripCountry country) {
        return new TripCountryResponse(country.code(), country.name());
    }
}
