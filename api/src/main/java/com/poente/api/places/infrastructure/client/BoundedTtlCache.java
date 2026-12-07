package com.poente.api.places.infrastructure.client;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/** Thread-safe bounded LRU in-memory cache whose entries expire a fixed TTL after being stored. */
public class BoundedTtlCache<K, V> {

    private final int maxSize;
    private final Duration ttl;
    private final Clock clock;
    private final Map<K, CacheEntry<V>> entries;

    public BoundedTtlCache(int maxSize, Duration ttl, Clock clock) {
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
            protected boolean removeEldestEntry(Map.Entry<K, CacheEntry<V>> eldest) {
                return size() > BoundedTtlCache.this.maxSize;
            }
        };
    }

    public synchronized Optional<V> get(K key) {
        if (key == null) {
            return Optional.empty();
        }
        CacheEntry<V> entry = entries.get(key);
        if (entry == null) {
            return Optional.empty();
        }
        if (!Instant.now(clock).isBefore(entry.expiresAt())) {
            entries.remove(key);
            return Optional.empty();
        }
        return Optional.of(entry.value());
    }

    public synchronized void put(K key, V value) {
        Objects.requireNonNull(key, "key is required");
        Objects.requireNonNull(value, "value is required");
        entries.put(key, new CacheEntry<>(value, Instant.now(clock).plus(ttl)));
    }

    private record CacheEntry<V>(V value, Instant expiresAt) {}
}
