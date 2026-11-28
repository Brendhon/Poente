package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Fetches a single activity inside an owned trip. */
@Service
public class GetActivityUseCase {

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;

    public GetActivityUseCase(TripRepository tripRepository, ActivityRepository activityRepository) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
    }

    @Transactional(readOnly = true, noRollbackFor = ActivityNotFoundException.class)
    public Activity execute(AuthPrincipal principal, UUID tripId, UUID activityId) {
        tripRepository
                .findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return activityRepository
                .findByIdAndTripId(activityId, tripId)
                .orElseThrow(() -> new ActivityNotFoundException(activityId));
    }
}
