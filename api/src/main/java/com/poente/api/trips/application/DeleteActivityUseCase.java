package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Deletes an activity belonging to an owned trip. */
@Service
public class DeleteActivityUseCase {

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;

    public DeleteActivityUseCase(TripRepository tripRepository, ActivityRepository activityRepository) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
    }

    @Transactional
    public void execute(AuthPrincipal principal, UUID tripId, UUID activityId) {
        tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        if (!activityRepository.deleteByIdAndTripId(activityId, tripId)) {
            throw new ActivityNotFoundException(activityId);
        }
    }
}
