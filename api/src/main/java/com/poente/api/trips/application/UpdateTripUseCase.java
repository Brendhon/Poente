package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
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
    private final Clock clock;

    public UpdateTripUseCase(TripRepository tripRepository, Clock clock) {
        this.tripRepository = tripRepository;
        this.clock = clock;
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, UUID tripId, TripDetails details) {
        Trip existing = tripRepository
                .findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Trip updated = existing.withDetails(
                details.name(),
                details.description(),
                details.country(),
                details.destinations(),
                details.startDate(),
                details.endDate(),
                Instant.now(clock));
        return tripRepository.save(updated);
    }
}
