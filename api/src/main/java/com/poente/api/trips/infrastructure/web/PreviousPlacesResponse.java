package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.PreviousPlaces;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Places from the traveler's other trips, best destination match first")
public record PreviousPlacesResponse(List<Item> items) {

    @Schema(description = "A place reused from another trip of the same traveler")
    public record Item(
            ActivityPlaceResponse place,
            @Schema(example = "Lisboa 2026", description = "Name of the trip the place was used in") String tripName,
            @Schema(
                            example = "DESTINATION",
                            description = "DESTINATION: shares a destination with this trip; COUNTRY: same country;"
                                    + " OTHER: neither")
                    PreviousPlaces.Match match) {}

    static PreviousPlacesResponse from(List<PreviousPlaces.PreviousPlace> places) {
        return new PreviousPlacesResponse(places.stream()
                .map(place -> new Item(ActivityPlaceResponse.from(place.place()), place.tripName(), place.match()))
                .toList());
    }
}
