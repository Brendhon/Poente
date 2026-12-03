package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.ActivityStatus;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Replaces every editable field of an activity inside an owned trip. */
@Service
public class UpdateActivityUseCase {

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;
    private final Clock clock;

    public UpdateActivityUseCase(
            TripRepository tripRepository, ActivityRepository activityRepository, Clock clock) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
        this.clock = clock;
    }

    @Transactional
    public Activity execute(AuthPrincipal principal, UUID tripId, UUID activityId, ActivityDetails details) {
        Trip trip = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Activity existing = findActivity(tripId, activityId);
        Instant now = Instant.now(clock);
        Activity updated = existing.withDetails(
                details.type(),
                details.subType(),
                details.title(),
                details.place(),
                details.startDate(),
                details.endDate(),
                details.startTime(),
                details.endTime(),
                details.notes(),
                now,
                details.cost() == null ? existing.costAmount() : details.cost().resolve(trip.defaultCurrency()));
        if (details.status() != null) updated = updated.withStatus(details.status(), now);
        updated.ensureWithinTripDates(trip.startDate(), trip.endDate());
        return activityRepository.save(updated);
    }

    @Transactional
    public Activity updateStatus(AuthPrincipal principal, UUID tripId, UUID activityId, ActivityStatus status) {
        tripRepository.findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Activity existing = findActivity(tripId, activityId);
        Activity updated = existing.withStatus(status, Instant.now(clock));
        return updated == existing ? existing : activityRepository.save(updated);
    }

    private Activity findActivity(UUID tripId, UUID activityId) {
        return activityRepository.findByIdAndTripId(activityId, tripId)
                .orElseThrow(() -> new ActivityNotFoundException(activityId));
    }
}
