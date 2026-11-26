package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.GeoCircle;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

@Schema(description = "Circular geographic bias for autocomplete suggestions")
public record PlaceLocationBiasRequest(
        @Schema(example = "-23.5505", description = "Center latitude in [-90, 90]")
                @NotNull(message = "locationBias.latitude is required")
                Double latitude,
        @Schema(example = "-46.6333", description = "Center longitude in [-180, 180]")
                @NotNull(message = "locationBias.longitude is required")
                Double longitude,
        @Schema(example = "5000", description = "Search radius in meters [1, 50000]")
                @NotNull(message = "locationBias.radius is required")
                Double radius) {

    GeoCircle toDomain() {
        return new GeoCircle(latitude, longitude, radius);
    }
}
