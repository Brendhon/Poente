package com.poente.api.places.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import com.poente.api.places.domain.Place;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;

class BoundedPlaceDetailsCacheTest {

    @Test
    void returnsCachedEntryBeforeTtlAndExpiresAfterTtl() {
        MutableClock clock = new MutableClock(Instant.parse("2026-11-26T12:00:00Z"));
        BoundedPlaceDetailsCache cache =
                new BoundedPlaceDetailsCache(10, Duration.ofMinutes(15), clock);

        Place place = samplePlace("place-1", "Museu");
        cache.put("place-1", place);

        assertThat(cache.get("place-1")).contains(place);

        clock.advance(Duration.ofMinutes(14).plusSeconds(59));
        assertThat(cache.get("place-1")).contains(place);

        clock.advance(Duration.ofSeconds(1));
        assertThat(cache.get("place-1")).isEmpty();
    }

    @Test
    void evictsLeastRecentlyUsedEntryWhenMaxSizeExceeded() {
        MutableClock clock = new MutableClock(Instant.parse("2026-11-26T12:00:00Z"));
        BoundedPlaceDetailsCache cache = new BoundedPlaceDetailsCache(2, Duration.ofMinutes(15), clock);

        Place p1 = samplePlace("p1", "Um");
        Place p2 = samplePlace("p2", "Dois");
        Place p3 = samplePlace("p3", "Três");

        cache.put("p1", p1);
        cache.put("p2", p2);
        // Accessing p1 promotes it as most recently used, so p2 becomes the LRU entry.
        assertThat(cache.get("p1")).contains(p1);

        cache.put("p3", p3);

        assertThat(cache.get("p1")).contains(p1);
        assertThat(cache.get("p2")).isEmpty();
        assertThat(cache.get("p3")).contains(p3);
    }

    private static Place samplePlace(String id, String name) {
        return new Place(
                id,
                name,
                null,
                null,
                null,
                null,
                List.of(),
                null,
                null,
                List.of(),
                null,
                null,
                null,
                null,
                null,
                List.of());
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        private MutableClock(Instant initial) {
            this.current = initial;
        }

        void advance(Duration delta) {
            this.current = this.current.plus(delta);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
