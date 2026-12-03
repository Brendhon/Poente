package com.poente.api.trips.domain.port;

import java.util.Optional;
import java.util.UUID;

public interface TripShareRepository {
    Optional<Link> findByTrip(UUID tripId);

    Optional<Access> findAccess(String token);

    Link enable(UUID tripId, Link link);

    void revoke(UUID tripId);

    enum TravelerVisibility { none, count, names }

    record Link(String token, boolean includeCosts, TravelerVisibility travelerVisibility) {}

    record Access(UUID tripId, UUID ownerId, boolean includeCosts, TravelerVisibility travelerVisibility) {}
}
