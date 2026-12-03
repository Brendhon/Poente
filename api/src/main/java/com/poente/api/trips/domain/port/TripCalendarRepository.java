package com.poente.api.trips.domain.port;

import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

public interface TripCalendarRepository {
    Optional<Settings> findByTrip(UUID tripId);

    Optional<Subscription> findByGeneration(UUID generation);

    void save(UUID tripId, Settings settings);

    void delete(UUID tripId);

    record Settings(UUID generation, ZoneId timeZone, Instant timeZoneChangedAt) {}

    record Subscription(UUID tripId, String tripName, ZoneId timeZone, Instant timeZoneChangedAt) {}
}
