package com.poente.api.places.domain.port;

import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceAutocompleteQuery;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlacePrediction;
import java.util.List;

/** Outbound port encapsulating Google Places API v1 lookups. */
public interface PlacesGateway {

    List<PlacePrediction> autocomplete(PlaceAutocompleteQuery query);

    Place getPlaceDetails(PlaceDetailsQuery query);
}
