package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.PlacePrediction;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Autocomplete suggestions returned for a query")
public record PlaceAutocompleteResponse(List<PlacePredictionResponse> suggestions) {

    static PlaceAutocompleteResponse from(List<PlacePrediction> predictions) {
        return new PlaceAutocompleteResponse(
                predictions.stream().map(PlacePredictionResponse::from).toList());
    }
}
