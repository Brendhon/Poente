package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripDatesConflictWithActivitiesException;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Replaces every editable field of a trip owned by the authenticated user. */
@Service
public class UpdateTripUseCase {

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;
    private final Clock clock;

    public UpdateTripUseCase(
            TripRepository tripRepository, ActivityRepository activityRepository, Clock clock) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
        this.clock = clock;
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, UUID tripId, TripDetails details) {
        Trip existing = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return tripRepository.save(validate(existing, details));
    }

    @Transactional(readOnly = true, noRollbackFor = TripDatesConflictWithActivitiesException.class)
    public Trip preview(AuthPrincipal principal, UUID tripId, TripDetails details) {
        Trip existing = tripRepository.findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return validate(existing, details);
    }

    private Trip validate(Trip existing, TripDetails details) {
        Trip updated = existing.withDetails(
                details.name(),
                details.description(),
                details.country(),
                details.destinations(),
                details.startDate(),
                details.endDate(),
                details.profile(),
                Instant.now(clock));
        long affectedActivitiesCount =
                activityRepository.countOutsideDateRange(existing.id(), updated.startDate(), updated.endDate());
        if (affectedActivitiesCount > 0) {
            throw new TripDatesConflictWithActivitiesException(affectedActivitiesCount);
        }
        return updated;
    }
}
