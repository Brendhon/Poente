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

    public GetPlaceDetailsUseCase(PlacesGateway placesGateway) {
        this.placesGateway = placesGateway;
    }

    public Place execute(AuthPrincipal principal, PlaceDetailsQuery query) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        Objects.requireNonNull(query, "Place details query is required");
        return placesGateway.getPlaceDetails(query);
    }
}
