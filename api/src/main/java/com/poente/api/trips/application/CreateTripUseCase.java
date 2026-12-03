package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.SavedTravelersUseCase.Selection;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripTraveler;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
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
    private final SavedTravelersUseCase savedTravelers;

    public CreateTripUseCase(TripRepository tripRepository, TripTravelerRepository travelers, Clock clock, SavedTravelersUseCase savedTravelers) {
        this.tripRepository = tripRepository;
        this.clock = clock;
        this.travelers = travelers;
        this.savedTravelers = savedTravelers;
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, TripDetails details) {
        return executeWithTravelers(principal, details, List.of()).trip();
    }

    public record Created(Trip trip, int namedCount) {}

    @Transactional
    public Created executeWithTravelers(AuthPrincipal principal, TripDetails details, List<Selection> selections) {
        var keys = new HashSet<UUID>();
        var roster = savedTravelers.resolve(principal, null, selections).stream()
                .filter(person -> person.personKey() == null || keys.add(person.personKey())).toList();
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
                now,
                details.defaultCurrency());
        trip.profile().validateTravelerCount(roster.size());
        Trip saved = tripRepository.save(trip);
        for (int index = 0; index < roster.size(); index++) {
            travelers.insert(new TripTraveler(UUID.randomUUID(), saved.id(), roster.get(index).details(), now.plus(index, java.time.temporal.ChronoUnit.MICROS), roster.get(index).personKey()));
        }
        return new Created(saved, roster.size());
    }
}
