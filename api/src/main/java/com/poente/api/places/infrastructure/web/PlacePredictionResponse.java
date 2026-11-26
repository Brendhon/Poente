package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.PlacePrediction;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Normalized autocomplete place suggestion")
public record PlacePredictionResponse(
        @Schema(example = "ChIJIQBpAG2ahYAR_6128GcTUEo") String placeId,
        @Schema(example = "Museu do Prado, Retiro, Madri, Espanha") String text,
        @Schema(example = "Museu do Prado") String mainText,
        @Schema(example = "Retiro, Madri, Espanha", nullable = true) String secondaryText,
        @Schema(example = "[\"museum\", \"tourist_attraction\"]") List<String> types) {

    static PlacePredictionResponse from(PlacePrediction prediction) {
        return new PlacePredictionResponse(
                prediction.placeId(),
                prediction.text(),
                prediction.mainText(),
                prediction.secondaryText(),
                prediction.types());
    }
}
