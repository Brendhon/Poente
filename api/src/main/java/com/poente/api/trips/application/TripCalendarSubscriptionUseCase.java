package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripCalendarRepository;
import com.poente.api.trips.domain.port.TripCalendarRepository.Settings;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TripCalendarSubscriptionUseCase {
    private static final Set<String> TIME_ZONES = ZoneId.getAvailableZoneIds();

    private final TripRepository trips;
    private final ActivityRepository activities;
    private final TripCalendarRepository calendars;
    private final Clock clock;

    public TripCalendarSubscriptionUseCase(TripRepository trips, ActivityRepository activities,
            TripCalendarRepository calendars, Clock clock) {
        this.trips = trips;
        this.activities = activities;
        this.calendars = calendars;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<Settings> status(AuthPrincipal principal, UUID tripId) {
        trips.findByIdAndOwner(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        return calendars.findByTrip(tripId);
    }

    @Transactional
    public Settings configure(AuthPrincipal principal, UUID tripId, String timeZone, String expectedGeneration) {
        lockOwnedTrip(principal, tripId);
        if (timeZone == null || timeZone.length() > 100 || !TIME_ZONES.contains(timeZone)) {
            throw new InvalidCalendarZoneException();
        }
        var current = calendars.findByTrip(tripId);
        verifyGeneration(current, expectedGeneration);
        var zone = ZoneId.of(timeZone);
        if (current.isPresent() && current.get().timeZone().equals(zone)) {
            return current.get();
        }
        UUID generation = current.map(Settings::generation).orElseGet(UUID::randomUUID);
        var settings = new Settings(generation, zone, clock.instant());
        calendars.save(tripId, settings);
        return settings;
    }

    @Transactional
    public Settings rotate(AuthPrincipal principal, UUID tripId, String expectedGeneration) {
        lockOwnedTrip(principal, tripId);
        var current = calendars.findByTrip(tripId);
        var active = current.orElseThrow(CalendarNotActiveException::new);
        verifyGeneration(current, expectedGeneration);
        var settings = new Settings(UUID.randomUUID(), active.timeZone(), active.timeZoneChangedAt());
        calendars.save(tripId, settings);
        return settings;
    }

    @Transactional
    public void revoke(AuthPrincipal principal, UUID tripId, String expectedGeneration) {
        lockOwnedTrip(principal, tripId);
        var current = calendars.findByTrip(tripId);
        if (current.isPresent()) {
            verifyGeneration(current, expectedGeneration);
            calendars.delete(tripId);
        }
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<Feed> read(UUID generation) {
        return calendars.findByGeneration(generation).map(subscription -> new Feed(
                subscription.tripName(), subscription.timeZone(), subscription.timeZoneChangedAt(),
                activities.findAllByTripId(subscription.tripId())));
    }

    private void lockOwnedTrip(AuthPrincipal principal, UUID tripId) {
        trips.findByIdAndOwnerForUpdate(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
    }

    private static void verifyGeneration(Optional<Settings> current, String expectedGeneration) {
        String actual = current.map(settings -> settings.generation().toString()).orElse("none");
        if (expectedGeneration != null && !expectedGeneration.equals(actual)) {
            throw new CalendarChangedException();
        }
    }

    public record Feed(String tripName, ZoneId timeZone, Instant timeZoneChangedAt, List<Activity> activities) {}

    public static final class InvalidCalendarZoneException extends RuntimeException {}

    public static final class CalendarNotActiveException extends RuntimeException {}

    public static final class CalendarChangedException extends RuntimeException {}
}
