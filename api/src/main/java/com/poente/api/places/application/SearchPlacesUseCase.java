package com.poente.api.places.application;

import com.poente.api.places.domain.PlaceNearbySearchQuery;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;

@Service
public class SearchPlacesUseCase {

    private final PlacesGateway placesGateway;

    public SearchPlacesUseCase(PlacesGateway placesGateway) {
        this.placesGateway = placesGateway;
    }

    public List<PlaceSearchResult> searchText(AuthPrincipal principal, PlaceTextSearchQuery query) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        return placesGateway.searchText(query);
    }

    public List<PlaceSearchResult> searchNearby(AuthPrincipal principal, PlaceNearbySearchQuery query) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        return placesGateway.searchNearby(query);
    }
}
