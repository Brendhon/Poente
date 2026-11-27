package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Creates a trip owned by the authenticated user. */
@Service
public class CreateTripUseCase {

    private final TripRepository tripRepository;
    private final Clock clock;

    public CreateTripUseCase(TripRepository tripRepository, Clock clock) {
        this.tripRepository = tripRepository;
        this.clock = clock;
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, TripDetails details) {
        Instant now = Instant.now(clock);
        Trip trip = new Trip(
                UUID.randomUUID(),
                principal.userId(),
                details.name(),
                details.description(),
                details.country(),
                details.destinations(),
                details.startDate(),
                details.endDate(),
                details.profile(),
                now,
                now);
        return tripRepository.save(trip);
    }
}
