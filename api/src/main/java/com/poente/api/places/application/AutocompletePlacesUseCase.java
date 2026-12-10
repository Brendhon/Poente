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
    private final PlaceLocaleResolver localeResolver;

    public AutocompletePlacesUseCase(PlacesGateway placesGateway, PlaceLocaleResolver localeResolver) {
        this.placesGateway = placesGateway;
        this.localeResolver = localeResolver;
    }

    public List<PlacePrediction> execute(AuthPrincipal principal, PlaceAutocompleteQuery query) {
        return execute(principal, query, null);
    }

    public List<PlacePrediction> execute(AuthPrincipal principal, PlaceAutocompleteQuery query, String acceptLanguage) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        Objects.requireNonNull(query, "Autocomplete query is required");
        var locale = localeResolver.resolve(principal, acceptLanguage);
        return placesGateway.autocomplete(new PlaceAutocompleteQuery(query.input(), query.locationBias(), query.includedPrimaryTypes(), query.sessionToken(), locale));
    }
}
