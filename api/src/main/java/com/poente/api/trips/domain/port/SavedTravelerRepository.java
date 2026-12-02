package com.poente.api.trips.domain.port;

import com.poente.api.trips.domain.TripTraveler.Details;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface SavedTravelerRepository {
    record Saved(UUID id, Details details) {}

    record Source(UUID id, String name, LocalDate startDate, LocalDate endDate) {}

    record Page<T>(List<T> items, long total, int page, int size) {}

    Page<Saved> list(UUID owner, int page, int size);

    Map<UUID, Saved> find(UUID owner, List<UUID> ids);

    Optional<Saved> findForUpdate(UUID owner, UUID id);

    void insert(UUID owner, Saved saved);

    boolean update(UUID owner, Saved saved);

    boolean delete(UUID owner, UUID id);

    Page<Source> sources(UUID owner, LocalDate today, String query, int page, int size);
}
