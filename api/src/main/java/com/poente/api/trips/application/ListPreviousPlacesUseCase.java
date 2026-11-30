package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.PreviousPlaces;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Lists places from the owner's other trips that can be reused in an owned trip. */
@Service
public class ListPreviousPlacesUseCase {

    /** Bounds the scan; deduplication shrinks it to {@link PreviousPlaces#LIMIT} places. */
    private static final int SOURCE_LIMIT = 500;

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;

    public ListPreviousPlacesUseCase(TripRepository tripRepository, ActivityRepository activityRepository) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
    }

    @Transactional(readOnly = true)
    public List<PreviousPlaces.PreviousPlace> execute(AuthPrincipal principal, UUID tripId) {
        Trip trip = tripRepository
                .findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return PreviousPlaces.rank(
                trip,
                activityRepository.findPlacedInOtherTrips(
                        principal.userId(), trip.id(), trip.country().code(), SOURCE_LIMIT));
    }
}
