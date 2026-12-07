package com.poente.api.places.infrastructure.client;

import com.poente.api.places.domain.PlacePhotoImage;
import com.poente.api.places.domain.PlacePhotosQuery;
import com.poente.api.places.domain.port.PlacePhotoCache;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Resolved photo lists keyed by place, width, and limit. The TTL must stay below how long Google
 * keeps a returned photo URL valid, so a cached URL never points at an expired image.
 */
@Component
public class InMemoryPlacePhotoCache implements PlacePhotoCache {

    private final BoundedTtlCache<PlacePhotosQuery, List<PlacePhotoImage>> cache;

    public InMemoryPlacePhotoCache(
            @Value("${app.places.photo-cache-ttl:PT1H}") Duration ttl,
            @Value("${app.places.photo-cache-max-size:500}") int maxSize,
            Clock clock) {
        this.cache = new BoundedTtlCache<>(maxSize, ttl, clock);
    }

    @Override
    public Optional<List<PlacePhotoImage>> get(PlacePhotosQuery query) {
        return cache.get(query);
    }

    @Override
    public void put(PlacePhotosQuery query, List<PlacePhotoImage> photos) {
        cache.put(query, List.copyOf(photos));
    }
}
