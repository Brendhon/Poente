package com.poente.api.trips.application;

import com.poente.api.trips.domain.TripCountry;
import com.poente.api.trips.domain.TripProfile;
import java.time.LocalDate;
import java.util.List;

/** Editable trip fields supplied on create and full update. */
public record TripDetails(
        String name,
        String description,
        TripCountry country,
        List<String> destinations,
        LocalDate startDate,
        LocalDate endDate,
        TripProfile profile,
        String defaultCurrency) {

    public TripDetails {
        profile = profile == null ? TripProfile.empty() : profile;
    }
}
