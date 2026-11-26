package com.poente.api.trips.infrastructure.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@Schema(description = "Primary trip country")
public record TripCountryRequest(
        @Schema(example = "PT", description = "Uppercase ISO 3166-1 alpha-2 country code")
                @NotBlank(message = "country.code is required")
                @Pattern(regexp = "[A-Z]{2}", message = "country.code must be an uppercase ISO 3166-1 alpha-2 code")
                String code,
        @Schema(example = "Portugal", description = "Country display name")
                @NotBlank(message = "country.name is required")
                @Size(max = 100, message = "country.name must not exceed 100 characters")
                String name) {}
