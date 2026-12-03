package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.SavedTravelersUseCase.Selection;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.TravelerNotFoundException;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.TripTraveler;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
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
    private final SavedTravelersUseCase saved;

    public TripTravelersUseCase(TripRepository trips, TripTravelerRepository travelers, Clock clock, SavedTravelersUseCase saved) {
        this.trips = trips;
        this.travelers = travelers;
        this.clock = clock;
        this.saved = saved;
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
        return add(principal, tripId, new Selection(details, false, null), alreadyCounted);
    }

    @Transactional
    public TripTraveler add(AuthPrincipal principal, UUID tripId, Selection selection, boolean alreadyCounted) {
        var result = addSelections(principal, tripId, List.of(selection), alreadyCounted);
        return result.travelers().getLast();
    }

    @Transactional
    public Roster addSelections(AuthPrincipal principal, UUID tripId, List<Selection> selections, boolean alreadyCounted) {
        if (alreadyCounted && selections.size() != 1) {
            throw new InvalidTripException("Identify one traveler at a time");
        }
        Trip trip = lockOwnedTrip(principal, tripId);
        var existing = new ArrayList<>(travelers.findAll(tripId));
        var identities = new HashSet<UUID>();
        existing.forEach(person -> identities.add(person.identity()));
        var additions = saved.resolve(principal, tripId, selections).stream()
                .filter(person -> person.personKey() == null || identities.add(person.personKey())).toList();
        if (additions.isEmpty()) return new Roster(trip, existing);
        var profile = alreadyCounted ? trip.profile().identifyTraveler() : trip.profile();
        profile.validateTravelerCount(existing.size() + additions.size());
        Instant now = Instant.now(clock);
        if (alreadyCounted) {
            trip = trips.save(trip.withDetails(trip.name(), trip.description(), trip.country(), trip.destinations(),
                    trip.startDate(), trip.endDate(), profile, now, trip.defaultCurrency()));
        }
        for (int i = 0; i < additions.size(); i++) {
            var person = additions.get(i);
            var traveler = new TripTraveler(UUID.randomUUID(), tripId, person.details(),
                    now.plus(i, java.time.temporal.ChronoUnit.MICROS), person.personKey());
            travelers.insert(traveler);
            existing.add(traveler);
        }
        return new Roster(trip, existing);
    }

    @Transactional
    public TripTraveler update(AuthPrincipal principal, UUID tripId, UUID travelerId, TripTraveler.Details details) {
        return update(principal, tripId, travelerId, details, false);
    }

    @Transactional
    public TripTraveler update(AuthPrincipal principal, UUID tripId, UUID travelerId,
            TripTraveler.Details details, boolean preservePreferences) {
        lockOwnedTrip(principal, tripId);
        var existing = travelers.find(tripId, travelerId).orElseThrow(TravelerNotFoundException::new);
        if (preservePreferences) {
            var prior = existing.details();
            details = new TripTraveler.Details(details.name(), details.ageGroup(), details.notes(),
                    prior.preferredPace(), prior.mobilityAccessibility(), prior.travelInterests());
        }
        var traveler = new TripTraveler(travelerId, tripId, details, existing.createdAt(), existing.personKey());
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
