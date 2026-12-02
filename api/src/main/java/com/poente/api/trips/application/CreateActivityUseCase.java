package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Creates an activity within an owned trip while holding a pessimistic lock on the trip row. */
@Service
public class CreateActivityUseCase {

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;
    private final Clock clock;

    public CreateActivityUseCase(
            TripRepository tripRepository, ActivityRepository activityRepository, Clock clock) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
        this.clock = clock;
    }

    @Transactional
    public Activity execute(AuthPrincipal principal, UUID tripId, ActivityDetails details) {
        Trip trip = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Instant now = Instant.now(clock);
        Activity activity = new Activity(
                UUID.randomUUID(),
                trip.id(),
                details.type(),
                details.subType(),
                details.title(),
                details.place(),
                details.startDate(),
                details.endDate(),
                details.startTime(),
                details.endTime(),
                details.notes(),
                details.status(),
                now,
                now,
                details.cost() == null ? null : details.cost().resolve(trip.defaultCurrency()));
        activity.ensureWithinTripDates(trip.startDate(), trip.endDate());
        return activityRepository.save(activity);
    }
}
