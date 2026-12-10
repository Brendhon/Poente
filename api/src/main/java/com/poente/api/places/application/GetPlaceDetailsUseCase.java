package com.poente.api.places.application;

import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.Objects;
import org.springframework.stereotype.Service;

/** Fetches normalized place details for an authenticated user. */
@Service
public class GetPlaceDetailsUseCase {

    private final PlacesGateway placesGateway;
    private final PlaceLocaleResolver localeResolver;

    public GetPlaceDetailsUseCase(PlacesGateway placesGateway, PlaceLocaleResolver localeResolver) {
        this.placesGateway = placesGateway;
        this.localeResolver = localeResolver;
    }

    public Place execute(AuthPrincipal principal, PlaceDetailsQuery query) {
        return execute(principal, query, null);
    }

    public Place execute(AuthPrincipal principal, PlaceDetailsQuery query, String acceptLanguage) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        Objects.requireNonNull(query, "Place details query is required");
        var locale = localeResolver.resolve(principal, acceptLanguage);
        return placesGateway.getPlaceDetails(new PlaceDetailsQuery(query.placeId(), query.sessionToken(), locale));
    }
}
