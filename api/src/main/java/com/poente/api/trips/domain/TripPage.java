package com.poente.api.trips.domain;

import java.util.List;

/** One page of trips plus the total number of trips matching the filter. */
public record TripPage(List<Trip> items, long total, int page, int size) {

    public TripPage {
        items = List.copyOf(items);
    }
}
