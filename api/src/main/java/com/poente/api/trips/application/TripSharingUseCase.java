package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripItinerary;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripExpenseRepository;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripShareRepository;
import com.poente.api.trips.domain.port.TripShareRepository.Link;
import java.security.SecureRandom;
import java.util.Base64;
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

    public TripSharingUseCase(
            TripRepository trips,
            ActivityRepository activities,
            TripExpenseRepository expenses,
            TripShareRepository shares) {
        this.trips = trips;
        this.activities = activities;
        this.expenses = expenses;
        this.shares = shares;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<Link> status(AuthPrincipal principal, UUID tripId) {
        trips.findByIdAndOwner(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        return shares.findByTrip(tripId);
    }

    @Transactional
    public Link enable(AuthPrincipal principal, UUID tripId, boolean includeCosts, String expectedToken) {
        trips.findByIdAndOwnerForUpdate(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        var current = shares.findByTrip(tripId);
        if (expectedToken != null && current.filter(link -> link.token().equals(expectedToken)).isEmpty()) {
            throw new SharingChangedException();
        }
        if (expectedToken == null && current.isPresent() && current.get().includeCosts() != includeCosts) {
            throw new SharingChangedException();
        }
        if (current.isPresent() && current.get().includeCosts() == includeCosts) {
            return current.get();
        }
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return shares.enable(tripId, new Link(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes), includeCosts));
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
    public SharedItinerary preview(AuthPrincipal principal, UUID tripId, boolean includeCosts) {
        var trip = trips.findByIdAndOwner(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        return itinerary(trip, includeCosts);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<SharedItinerary> read(String token) {
        if (token == null || !TOKEN_PATTERN.matcher(token).matches()) {
            return Optional.empty();
        }
        return shares.findAccess(token).flatMap(access -> trips.findByIdAndOwner(access.tripId(), access.ownerId())
                .map(trip -> itinerary(trip, access.includeCosts())));
    }

    private SharedItinerary itinerary(Trip trip, boolean includeCosts) {
        return new SharedItinerary(
                trip,
                TripItinerary.assemble(
                        trip,
                        activities.findAllByTripId(trip.id()),
                        expenses.findAllByTripId(trip.id()),
                        0),
                includeCosts);
    }

    public record SharedItinerary(Trip trip, TripItinerary itinerary, boolean includeCosts) {}

    public static final class SharingChangedException extends RuntimeException {}
}
