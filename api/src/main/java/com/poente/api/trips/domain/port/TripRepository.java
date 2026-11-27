package com.poente.api.trips.domain.port;

import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripFilter;
import com.poente.api.trips.domain.TripPage;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

/** Trip persistence port; every lookup and mutation is scoped by the owning user. */
public interface TripRepository {

    Trip save(Trip trip);

    Optional<Trip> findByIdAndOwner(UUID tripId, UUID ownerUserId);

    Optional<Trip> findByIdAndOwnerForUpdate(UUID tripId, UUID ownerUserId);

    TripPage findPage(UUID ownerUserId, TripFilter filter, LocalDate today, int page, int size);

    /** Returns {@code false} when no trip with this ID is owned by the user. */
    boolean deleteByIdAndOwner(UUID tripId, UUID ownerUserId);
}
