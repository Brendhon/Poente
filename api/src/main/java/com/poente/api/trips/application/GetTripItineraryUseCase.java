package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripItinerary;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Assembles the day-grouped itinerary for an owned trip. */
@Service
public class GetTripItineraryUseCase {

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;

    public GetTripItineraryUseCase(TripRepository tripRepository, ActivityRepository activityRepository) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
    }

    @Transactional(readOnly = true)
    public TripItinerary execute(AuthPrincipal principal, UUID tripId) {
        Trip trip = tripRepository
                .findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        List<Activity> activities = activityRepository.findAllByTripId(trip.id());
        return TripItinerary.assemble(trip, activities);
    }
}
