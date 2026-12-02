package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripTraveler;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Creates a trip owned by the authenticated user. */
@Service
public class CreateTripUseCase {

    private final TripRepository tripRepository;
    private final Clock clock;
    private final TripTravelerRepository travelers;

    public CreateTripUseCase(TripRepository tripRepository, TripTravelerRepository travelers, Clock clock) {
        this.tripRepository = tripRepository;
        this.clock = clock;
        this.travelers = travelers;
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, TripDetails details) {
        return execute(principal, details, List.of());
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, TripDetails details, List<TripTraveler.Details> roster) {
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
        trip.profile().validateTravelerCount(roster.size());
        Trip saved = tripRepository.save(trip);
        for (int index = 0; index < roster.size(); index++) {
            travelers.insert(new TripTraveler(UUID.randomUUID(), saved.id(), roster.get(index), now.plus(index, java.time.temporal.ChronoUnit.MICROS)));
        }
        return saved;
    }
}
