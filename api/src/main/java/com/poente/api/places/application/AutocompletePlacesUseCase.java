package com.poente.api.places.application;

import com.poente.api.places.domain.PlaceAutocompleteQuery;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;

/** Autocompletes place suggestions for an authenticated user. */
@Service
public class AutocompletePlacesUseCase {

    private final PlacesGateway placesGateway;

    public AutocompletePlacesUseCase(PlacesGateway placesGateway) {
        this.placesGateway = placesGateway;
    }

    public List<PlacePrediction> execute(AuthPrincipal principal, PlaceAutocompleteQuery query) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        Objects.requireNonNull(query, "Autocomplete query is required");
        return placesGateway.autocomplete(query);
    }
}
