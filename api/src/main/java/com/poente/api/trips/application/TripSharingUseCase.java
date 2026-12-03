package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripExpense;
import com.poente.api.trips.domain.TripItinerary;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripExpenseRepository;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripShareRepository;
import com.poente.api.trips.domain.port.TripShareRepository.Link;
import com.poente.api.trips.domain.port.TripShareRepository.TravelerVisibility;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TripSharingUseCase {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pattern TOKEN_PATTERN = Pattern.compile("[A-Za-z0-9_-]{43}");

    private final TripRepository trips;
    private final ActivityRepository activities;
    private final TripExpenseRepository expenses;
    private final TripShareRepository shares;
    private final TripTravelerRepository travelers;

    public TripSharingUseCase(
            TripRepository trips,
            ActivityRepository activities,
            TripExpenseRepository expenses,
            TripShareRepository shares,
            TripTravelerRepository travelers) {
        this.trips = trips;
        this.activities = activities;
        this.expenses = expenses;
        this.shares = shares;
        this.travelers = travelers;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<Link> status(AuthPrincipal principal, UUID tripId) {
        trips.findByIdAndOwner(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        return shares.findByTrip(tripId);
    }

    @Transactional
    public Link enable(AuthPrincipal principal, UUID tripId, boolean includeCosts, TravelerVisibility requestedVisibility,
            String expectedToken, Link expectedSettings) {
        trips.findByIdAndOwnerForUpdate(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        var current = shares.findByTrip(tripId);
        if (expectedToken != null && current.filter(link -> link.token().equals(expectedToken)).isEmpty()) {
            throw new SharingChangedException();
        }
        if (expectedSettings != null && current.filter(expectedSettings::equals).isEmpty()) {
            throw new SharingChangedException();
        }
        var visibility = Objects.requireNonNullElseGet(requestedVisibility,
                () -> current.map(Link::travelerVisibility).orElse(TravelerVisibility.none));
        if (current.isPresent()) {
            var link = current.get();
            if (link.includeCosts() == includeCosts && link.travelerVisibility() == visibility) {
                return link;
            }
            if (expectedToken == null) throw new SharingChangedException();
            return shares.enable(tripId, new Link(link.token(), includeCosts, visibility));
        }
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return shares.enable(tripId, new Link(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes),
                includeCosts, visibility));
    }

    @Transactional
    public void revoke(AuthPrincipal principal, UUID tripId, String expectedToken) {
        trips.findByIdAndOwnerForUpdate(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        if (expectedToken != null && shares.findByTrip(tripId).filter(link -> !link.token().equals(expectedToken)).isPresent()) {
            throw new SharingChangedException();
        }
        shares.revoke(tripId);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public SharedItinerary preview(AuthPrincipal principal, UUID tripId, boolean includeCosts, TravelerVisibility visibility) {
        var trip = trips.findByIdAndOwner(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        return itinerary(trip, includeCosts, visibility);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<SharedItinerary> read(String token) {
        if (token == null || !TOKEN_PATTERN.matcher(token).matches()) {
            return Optional.empty();
        }
        return shares.findAccess(token).flatMap(access -> trips.findByIdAndOwner(access.tripId(), access.ownerId())
                .map(trip -> itinerary(trip, access.includeCosts(), access.travelerVisibility())));
    }

    private SharedItinerary itinerary(Trip trip, boolean includeCosts, TravelerVisibility visibility) {
        var names = visibility == TravelerVisibility.names
                ? travelers.findAll(trip.id()).stream().map(person -> person.details().name()).toList()
                : null;
        int namedCount = names != null ? names.size() : includeCosts || visibility == TravelerVisibility.count
                ? travelers.countByTrip(List.of(trip.id())).getOrDefault(trip.id(), 0) : 0;
        var tripActivities = activities.findAllByTripId(trip.id());
        var tripExpenses = includeCosts ? expenses.findAllByTripId(trip.id()) : List.<TripExpense>of();
        boolean hasCosts = includeCosts && (!tripExpenses.isEmpty()
                || tripActivities.stream().anyMatch(activity -> activity.costAmount() != null));
        return new SharedItinerary(trip, TripItinerary.assemble(trip, tripActivities, tripExpenses, namedCount),
                includeCosts, hasCosts, visibility, trip.profile().effectiveTravelerCount(namedCount), names);
    }

    public record SharedItinerary(Trip trip, TripItinerary itinerary, boolean includeCosts,
            boolean hasCosts, TravelerVisibility travelerVisibility, Integer travelerCount, List<String> travelerNames) {}

    public static final class SharingChangedException extends RuntimeException {}
}
