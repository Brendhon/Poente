package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.PlaceAutocompleteQuery;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

@Schema(description = "Place autocomplete search request")
public record PlaceAutocompleteRequest(
        @Schema(example = "Museu do Prado", description = "Non-empty search query (1-200 characters)")
                @NotBlank(message = "input is required")
                @Size(max = 200, message = "input must not exceed 200 characters")
                String input,
        @Schema(description = "Optional circular location bias", nullable = true) @Valid
                PlaceLocationBiasRequest locationBias,
        @Schema(
                        example = "[\"museum\", \"tourist_attraction\"]",
                        description = "Optional primary place types (at most 5)",
                        nullable = true)
                @Size(max = 5, message = "includedPrimaryTypes must contain at most 5 items")
                List<
                                @NotBlank(message = "each includedPrimaryType must not be blank")
                                @Size(
                                        max = 64,
                                        message = "each includedPrimaryType must not exceed 64 characters")
                                String>
                        includedPrimaryTypes,
        @Schema(
                        example = "8f6d2c1e-7c7e-4b3b-8a6b-2c2e8a7f1a11",
                        description = "Optional session token grouping autocomplete and details calls",
                        nullable = true)
                @Size(max = 128, message = "sessionToken must not exceed 128 characters")
                String sessionToken) {

    PlaceAutocompleteQuery toQuery() {
        return new PlaceAutocompleteQuery(
                input,
                locationBias == null ? null : locationBias.toDomain(),
                includedPrimaryTypes,
                sessionToken);
    }
}
