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
    private final PlaceLocaleResolver localeResolver;

    public SearchPlacesUseCase(PlacesGateway placesGateway, PlaceLocaleResolver localeResolver) {
        this.placesGateway = placesGateway;
        this.localeResolver = localeResolver;
    }

    public List<PlaceSearchResult> searchText(AuthPrincipal principal, PlaceTextSearchQuery query) {
        return searchText(principal, query, null);
    }

    public List<PlaceSearchResult> searchText(AuthPrincipal principal, PlaceTextSearchQuery query, String acceptLanguage) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        var locale = localeResolver.resolve(principal, acceptLanguage);
        return placesGateway.searchText(new PlaceTextSearchQuery(query.textQuery(), query.locationBias(), query.includedType(), locale));
    }

    public List<PlaceSearchResult> searchNearby(AuthPrincipal principal, PlaceNearbySearchQuery query) {
        return searchNearby(principal, query, null);
    }

    public List<PlaceSearchResult> searchNearby(AuthPrincipal principal, PlaceNearbySearchQuery query, String acceptLanguage) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        var locale = localeResolver.resolve(principal, acceptLanguage);
        return placesGateway.searchNearby(new PlaceNearbySearchQuery(query.locationRestriction(), query.includedPrimaryTypes(), query.rankPreference(), locale));
    }
}
