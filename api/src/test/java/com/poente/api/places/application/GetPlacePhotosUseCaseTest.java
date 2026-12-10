package com.poente.api.places.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceAutocompleteQuery;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceNearbySearchQuery;
import com.poente.api.places.domain.PlacePhoto;
import com.poente.api.places.domain.PlacePhotoImage;
import com.poente.api.places.domain.PlacePhotos;
import com.poente.api.places.domain.PlacePhotosQuery;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.places.domain.port.PlacePhotoUsageRepository;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.places.infrastructure.client.InMemoryPlacePhotoCache;
import com.poente.api.shared.security.AuthPrincipal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class GetPlacePhotosUseCaseTest {

    private static final AuthPrincipal PRINCIPAL = new AuthPrincipal(UUID.randomUUID(), "a@example.com", "A");
    private static final Duration CACHE_TTL = Duration.ofHours(1);

    private final MutableClock clock = new MutableClock(Instant.parse("2026-01-31T23:00:00Z"));
    private final FakeGateway gateway = new FakeGateway();
    private final FakeUsage usage = new FakeUsage();

    private GetPlacePhotosUseCase useCase(int monthlyBudget, int cacheMaxSize) {
        return new GetPlacePhotosUseCase(
                gateway,
                new GetPlaceDetailsUseCase(gateway, new PlaceLocaleResolver(mock(AuthUserRepository.class))),
                new InMemoryPlacePhotoCache(CACHE_TTL, cacheMaxSize, clock),
                usage,
                monthlyBudget,
                clock);
    }

    @Test
    void cacheHitInAnotherLanguageReturnsTheSameUrlsWithoutBillingAnotherPhoto() {
        var useCase = useCase(100, 10);
        var query = PlacePhotosQuery.of("p1", "thumbnail", 1);

        PlacePhotos first = useCase.execute(PRINCIPAL, query, "en");
        int callsAfterFirst = gateway.calls();
        PlacePhotos second = useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", "thumbnail", 1));

        assertThat(first.photos()).extracting(PlacePhotoImage::uri).containsExactly("https://img/p1/a/400");
        assertThat(second).isEqualTo(first);
        assertThat(callsAfterFirst).isEqualTo(2);
        assertThat(gateway.calls()).isEqualTo(callsAfterFirst);
        assertThat(usage.count(YearMonth.of(2026, 1))).isEqualTo(1);
    }

    @Test
    void sizeAndLimitAreSeparateCacheEntries() {
        var useCase = useCase(100, 10);

        useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", "thumbnail", 1));
        PlacePhotos gallery = useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", null, null));

        assertThat(gallery.photos())
                .extracting(PlacePhotoImage::uri)
                .containsExactly("https://img/p1/a/800", "https://img/p1/b/800", "https://img/p1/c/800");
        assertThat(gateway.mediaCalls).hasSize(4);
    }

    @Test
    void expiredEntryResolvesAgain() {
        var useCase = useCase(100, 10);
        var query = PlacePhotosQuery.of("p1", "thumbnail", 1);

        useCase.execute(PRINCIPAL, query);
        clock.advance(CACHE_TTL.minusSeconds(1));
        useCase.execute(PRINCIPAL, query);
        assertThat(gateway.mediaCalls).hasSize(1);

        clock.advance(Duration.ofSeconds(1));
        useCase.execute(PRINCIPAL, query);
        assertThat(gateway.mediaCalls).hasSize(2);
    }

    @Test
    void leastRecentlyUsedEntryIsEvictedWhenTheCacheIsFull() {
        var useCase = useCase(100, 1);

        useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", "thumbnail", 1));
        useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p2", "thumbnail", 1));
        useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", "thumbnail", 1));

        assertThat(gateway.mediaCalls).hasSize(3);
    }

    @Test
    void reachedBudgetStopsShortWarnsOnceAndCachesOnlyWhatWasPaidFor() {
        var useCase = useCase(2, 10);

        PlacePhotos partial = useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", null, null));
        PlacePhotos exhausted = useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p2", null, null));

        assertThat(partial.budgetExhausted()).isTrue();
        assertThat(partial.photos()).hasSize(2);
        assertThat(exhausted.budgetExhausted()).isTrue();
        assertThat(exhausted.photos()).isEmpty();
        assertThat(gateway.mediaCalls).hasSize(2);
        assertThat(usage.count(YearMonth.of(2026, 1))).isEqualTo(2);
        assertThat(usage.warningClaims).isEqualTo(2);
        assertThat(usage.warnedMonths).containsExactly(YearMonth.of(2026, 1));

        // The paid partial list replays from the cache; the empty one asks the budget again.
        PlacePhotos partialAgain = useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", null, null));
        assertThat(partialAgain.photos()).isEqualTo(partial.photos());
        assertThat(usage.warningClaims).isEqualTo(2);
        useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p2", null, null));
        assertThat(usage.warningClaims).isEqualTo(3);
        assertThat(gateway.mediaCalls).hasSize(2);
    }

    @Test
    void newMonthStartsAFreshBudget() {
        var useCase = useCase(1, 10);
        assertThat(useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", "thumbnail", 1)).budgetExhausted())
                .isFalse();
        assertThat(useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p2", "thumbnail", 1)).budgetExhausted())
                .isTrue();

        clock.advance(Duration.ofHours(1)); // 2026-02-01T00:00Z
        PlacePhotos february = useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p2", "thumbnail", 1));

        assertThat(february.budgetExhausted()).isFalse();
        assertThat(february.photos()).hasSize(1);
        assertThat(usage.count(YearMonth.of(2026, 1))).isEqualTo(1);
        assertThat(usage.count(YearMonth.of(2026, 2))).isEqualTo(1);
    }

    @Test
    void failedPhotoIsSkippedAndThePartialListIsCachedSoItIsNotBilledAgain() {
        var useCase = useCase(100, 10);
        gateway.failingPhotos.add("places/p1/photos/b");
        var query = PlacePhotosQuery.of("p1", null, null);

        PlacePhotos result = useCase.execute(PRINCIPAL, query);
        useCase.execute(PRINCIPAL, query);

        assertThat(result.photos()).extracting(PlacePhotoImage::uri)
                .containsExactly("https://img/p1/a/800", "https://img/p1/c/800");
        assertThat(result.budgetExhausted()).isFalse();
        assertThat(gateway.mediaCalls).hasSize(3);
        assertThat(usage.count(YearMonth.of(2026, 1))).isEqualTo(3);
    }

    @Test
    void placeWithoutPhotosCountsNothing() {
        var useCase = useCase(100, 10);
        gateway.withoutPhotos.add("p1");

        PlacePhotos result = useCase.execute(PRINCIPAL, PlacePhotosQuery.of("p1", null, null));

        assertThat(result.photos()).isEmpty();
        assertThat(result.budgetExhausted()).isFalse();
        assertThat(usage.count(YearMonth.of(2026, 1))).isZero();
    }

    private static final class FakeGateway implements PlacesGateway {
        final List<String> detailsCalls = new ArrayList<>();
        final List<String> mediaCalls = new ArrayList<>();
        final Set<String> failingPhotos = new HashSet<>();
        final Set<String> withoutPhotos = new HashSet<>();

        int calls() {
            return detailsCalls.size() + mediaCalls.size();
        }

        @Override
        public List<PlacePrediction> autocomplete(PlaceAutocompleteQuery query) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<PlaceSearchResult> searchText(PlaceTextSearchQuery query) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<PlaceSearchResult> searchNearby(PlaceNearbySearchQuery query) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Place getPlaceDetails(PlaceDetailsQuery query) {
            String id = query.placeId();
            detailsCalls.add(id);
            List<PlacePhoto> photos = withoutPhotos.contains(id)
                    ? List.of()
                    : List.of("a", "b", "c").stream()
                            .map(ref -> new PlacePhoto("places/" + id + "/photos/" + ref, 4032, 3024, List.of()))
                            .toList();
            return new Place(
                    id, "Place " + id, null, null, null, null, List.of(), null, null, List.of(), null, null, null,
                    null, null, photos);
        }

        @Override
        public String photoUri(String photoName, int maxWidthPx) {
            mediaCalls.add(photoName);
            if (failingPhotos.contains(photoName)) {
                throw new PlacesUnavailableException("media down");
            }
            return "https://img/" + photoName.replace("places/", "").replace("/photos", "") + "/" + maxWidthPx;
        }
    }

    /** Mirrors the SQL upsert: counts only while below the budget; one warning claim per month. */
    private static final class FakeUsage implements PlacePhotoUsageRepository {
        final Map<YearMonth, Integer> counts = new HashMap<>();
        final Set<YearMonth> warnedMonths = new HashSet<>();
        int warningClaims;

        int count(YearMonth month) {
            return counts.getOrDefault(month, 0);
        }

        @Override
        public boolean recordBilledPhoto(YearMonth month, int monthlyBudget) {
            if (count(month) >= monthlyBudget) {
                return false;
            }
            counts.merge(month, 1, Integer::sum);
            return true;
        }

        @Override
        public boolean claimBudgetWarning(YearMonth month) {
            warningClaims++;
            return warnedMonths.add(month);
        }
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        private MutableClock(Instant initial) {
            this.current = initial;
        }

        void advance(Duration delta) {
            current = current.plus(delta);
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
