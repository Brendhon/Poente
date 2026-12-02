package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.TravelerNotFoundException;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.TripTraveler;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TripTravelersUseCase {

    private final TripRepository trips;
    private final TripTravelerRepository travelers;
    private final Clock clock;

    public TripTravelersUseCase(TripRepository trips, TripTravelerRepository travelers, Clock clock) {
        this.trips = trips;
        this.travelers = travelers;
        this.clock = clock;
    }

    public record Roster(Trip trip, List<TripTraveler> travelers) {}

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Roster getRoster(AuthPrincipal principal, UUID tripId) {
        var trip = trips.findByIdAndOwner(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        return new Roster(trip, travelers.findAll(tripId));
    }

    public Map<UUID, Integer> countsForTrips(List<Trip> ownedTrips) {
        return travelers.countByTrip(ownedTrips.stream().map(Trip::id).toList());
    }

    @Transactional
    public TripTraveler add(AuthPrincipal principal, UUID tripId, TripTraveler.Details details, boolean alreadyCounted) {
        Trip trip = lockOwnedTrip(principal, tripId);
        var profile = alreadyCounted ? trip.profile().identifyTraveler() : trip.profile();
        int namedCount = travelers.countByTrip(List.of(tripId)).getOrDefault(tripId, 0);
        profile.validateTravelerCount(namedCount + 1);
        Instant now = Instant.now(clock);
        if (alreadyCounted) {
            trips.save(trip.withDetails(trip.name(), trip.description(), trip.country(), trip.destinations(),
                    trip.startDate(), trip.endDate(), profile, now));
        }
        var traveler = new TripTraveler(UUID.randomUUID(), tripId, details, now);
        travelers.insert(traveler);
        return traveler;
    }

    @Transactional
    public TripTraveler update(AuthPrincipal principal, UUID tripId, UUID travelerId, TripTraveler.Details details) {
        lockOwnedTrip(principal, tripId);
        var existing = travelers.find(tripId, travelerId).orElseThrow(TravelerNotFoundException::new);
        var traveler = new TripTraveler(travelerId, tripId, details, existing.createdAt());
        travelers.update(traveler);
        return traveler;
    }

    @Transactional
    public void remove(AuthPrincipal principal, UUID tripId, UUID travelerId) {
        lockOwnedTrip(principal, tripId);
        if (!travelers.delete(tripId, travelerId)) throw new TravelerNotFoundException();
    }

    private Trip lockOwnedTrip(AuthPrincipal principal, UUID tripId) {
        return trips.findByIdAndOwnerForUpdate(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
    }
}
