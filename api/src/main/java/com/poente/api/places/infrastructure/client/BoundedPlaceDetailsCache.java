package com.poente.api.places.infrastructure.client;

import com.poente.api.places.domain.Place;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/** Thread-safe bounded LRU in-memory cache with short TTL for Place Details snapshots. */
public class BoundedPlaceDetailsCache {

    private final int maxSize;
    private final Duration ttl;
    private final Clock clock;
    private final Map<String, CacheEntry> entries;

    public BoundedPlaceDetailsCache(int maxSize, Duration ttl, Clock clock) {
        if (maxSize < 1) {
            throw new IllegalArgumentException("maxSize must be at least 1");
        }
        if (ttl == null || ttl.isNegative() || ttl.isZero()) {
            throw new IllegalArgumentException("ttl must be positive");
        }
        this.maxSize = maxSize;
        this.ttl = ttl;
        this.clock = Objects.requireNonNull(clock, "clock is required");
        this.entries = new LinkedHashMap<>(Math.min(maxSize, 16), 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, CacheEntry> eldest) {
                return size() > BoundedPlaceDetailsCache.this.maxSize;
            }
        };
    }

    public synchronized Optional<Place> get(String placeId) {
        if (placeId == null || placeId.isBlank()) {
            return Optional.empty();
        }
        CacheEntry entry = entries.get(placeId);
        if (entry == null) {
            return Optional.empty();
        }
        if (!Instant.now(clock).isBefore(entry.expiresAt())) {
            entries.remove(placeId);
            return Optional.empty();
        }
        return Optional.of(entry.place());
    }

    public synchronized void put(String placeId, Place place) {
        Objects.requireNonNull(placeId, "placeId is required");
        Objects.requireNonNull(place, "place is required");
        entries.put(placeId, new CacheEntry(place, Instant.now(clock).plus(ttl)));
    }

    private record CacheEntry(Place place, Instant expiresAt) {}
}
