package com.poente.api.places.domain.port;

import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceAutocompleteQuery;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceNearbySearchQuery;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import java.util.List;

/** Outbound port encapsulating Google Places API v1 lookups. */
public interface PlacesGateway {

    List<PlacePrediction> autocomplete(PlaceAutocompleteQuery query);

    List<PlaceSearchResult> searchText(PlaceTextSearchQuery query);

    List<PlaceSearchResult> searchNearby(PlaceNearbySearchQuery query);

    Place getPlaceDetails(PlaceDetailsQuery query);
}
