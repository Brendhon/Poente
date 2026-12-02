package com.poente.api.trips.domain.port;

import com.poente.api.trips.domain.TripTraveler;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface TripTravelerRepository {
    List<TripTraveler> findAll(UUID tripId);

    Optional<TripTraveler> find(UUID tripId, UUID travelerId);

    Map<UUID, Integer> countByTrip(List<UUID> tripIds);

    void insert(TripTraveler traveler);

    void update(TripTraveler traveler);

    boolean delete(UUID tripId, UUID travelerId);
}
