package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.GeoCircle;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

@Schema(name = "PlaceLocationBiasRequest", description = "Circular geographic bias or restriction")
public record PlaceCircleRequest(
        @Schema(example = "-23.5505", description = "Center latitude in [-90, 90]")
                @NotNull(message = "latitude is required")
                Double latitude,
        @Schema(example = "-46.6333", description = "Center longitude in [-180, 180]")
                @NotNull(message = "longitude is required")
                Double longitude,
        @Schema(example = "5000", description = "Search radius in meters [1, 50000]")
                @NotNull(message = "radius is required")
                Double radius) {

    GeoCircle toDomain() {
        return new GeoCircle(latitude, longitude, radius);
    }
}
