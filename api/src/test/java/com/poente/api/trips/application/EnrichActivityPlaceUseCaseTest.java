package com.poente.api.trips.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceAutocompleteQuery;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceNearbySearchQuery;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityPlace;
import com.poente.api.trips.domain.ActivityStatus;
import com.poente.api.trips.domain.ActivityType;
import com.poente.api.trips.domain.PreviousPlaces;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripCountry;
import com.poente.api.trips.domain.TripFilter;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.TripPage;
import com.poente.api.trips.domain.TripProfile;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class EnrichActivityPlaceUseCaseTest {

    private static final Instant NOW = Instant.parse("2027-02-01T10:00:00Z");
    private static final LocalDate DAY = LocalDate.of(2027, 6, 10);
    private static final UUID OWNER_ID = UUID.randomUUID();
    private static final AuthPrincipal OWNER = new AuthPrincipal(OWNER_ID, "owner@example.com", "Viajante");

    @Test
    void enrichesConfidentMatchAndInfersSubType() {
        var trips = new InMemoryTripRepository();
        var activities = new InMemoryActivityRepository();
        var gateway = new StubPlacesGateway();
        var useCase = useCase(trips, activities, gateway);

        Trip trip = trip("Visconde de Mauá", "BR", "Brasil");
        trips.save(trip);
        Activity activity = activity(trip.id(), ActivityType.ACCOMMODATION, "Princesa Isabel Pousada e Hotel – Visconde");
        activities.save(activity);

        gateway.searchResults = List.of(
                new PlaceSearchResult("ChIJwrong", "Hotel Fazenda Outro", "Estrada X"),
                new PlaceSearchResult("ChIJprincesa", "Pousada Princesa Isabel", "Visconde de Mauá, RJ"));
        gateway.detailsById.put("ChIJprincesa", place("ChIJprincesa", "Pousada Princesa Isabel", "guest_house"));

        Activity enriched = useCase.execute(OWNER, trip.id(), activity.id());

        assertThat(gateway.textQueries).containsExactly("Princesa Isabel Pousada e Hotel – Visconde, Visconde de Mauá, Brasil");
        assertThat(gateway.detailsQueries).containsExactly("ChIJprincesa");
        assertThat(enriched.place()).isNotNull();
        assertThat(enriched.place().placeId()).isEqualTo("ChIJprincesa");
        assertThat(enriched.subType()).isEqualTo("guest_house");
        assertThat(enriched.placeLookupAttemptedAt()).isEqualTo(NOW);
        assertThat(enriched.canEnrichPlace()).isFalse();

        // Second call must not query Google Places again.
        Activity second = useCase.execute(OWNER, trip.id(), activity.id());
        assertThat(second.place()).isNotNull();
        assertThat(gateway.textQueries).hasSize(1);
    }

    @Test
    void skipsGenericTitlesAndMarksAttemptedWithoutCallingPlaces() {
        var trips = new InMemoryTripRepository();
        var activities = new InMemoryActivityRepository();
        var gateway = new StubPlacesGateway();
        var useCase = useCase(trips, activities, gateway);

        Trip trip = trip("Lisboa", "PT", "Portugal");
        trips.save(trip);
        Activity generic = activity(trip.id(), ActivityType.FOOD, "Almoço no hotel");
        activities.save(generic);

        Activity result = useCase.execute(OWNER, trip.id(), generic.id());

        assertThat(gateway.textQueries).isEmpty();
        assertThat(result.place()).isNull();
        assertThat(result.placeLookupAttemptedAt()).isEqualTo(NOW);
        assertThat(result.canEnrichPlace()).isFalse();
    }

    @Test
    void skipsIneligibleCategoriesWithoutCallingPlaces() {
        var trips = new InMemoryTripRepository();
        var activities = new InMemoryActivityRepository();
        var gateway = new StubPlacesGateway();
        var useCase = useCase(trips, activities, gateway);

        Trip trip = trip("Lisboa", "PT", "Portugal");
        trips.save(trip);
        Activity transport = activity(trip.id(), ActivityType.TRANSPORTATION, "Voo TAP TP82");
        activities.save(transport);

        Activity result = useCase.execute(OWNER, trip.id(), transport.id());

        assertThat(gateway.textQueries).isEmpty();
        assertThat(result.placeLookupAttemptedAt()).isNull();
        assertThat(result.canEnrichPlace()).isFalse();
    }

    @Test
    void marksAttemptedWhenResultsAreNotConfidentEnough() {
        var trips = new InMemoryTripRepository();
        var activities = new InMemoryActivityRepository();
        var gateway = new StubPlacesGateway();
        var useCase = useCase(trips, activities, gateway);

        Trip trip = trip("Lisboa", "PT", "Portugal");
        trips.save(trip);
        Activity activity = activity(trip.id(), ActivityType.FOOD, "Taberna da Rua das Flores");
        activities.save(activity);

        gateway.searchResults = List.of(new PlaceSearchResult("ChIJother", "Cervejaria Ramiro", "Lisboa"));

        Activity result = useCase.execute(OWNER, trip.id(), activity.id());

        assertThat(gateway.textQueries).hasSize(1);
        assertThat(gateway.detailsQueries).isEmpty();
        assertThat(result.place()).isNull();
        assertThat(result.placeLookupAttemptedAt()).isEqualTo(NOW);
        assertThat(result.canEnrichPlace()).isFalse();
    }

    @Test
    void leavesAttemptUnmarkedWhenPlacesIsUnavailableOrTimesOut() {
        var trips = new InMemoryTripRepository();
        var activities = new InMemoryActivityRepository();
        var gateway = new StubPlacesGateway();
        var useCase = useCase(trips, activities, gateway);

        Trip trip = trip("Lisboa", "PT", "Portugal");
        trips.save(trip);
        Activity activity = activity(trip.id(), ActivityType.LEISURE, "Museu Calouste Gulbenkian");
        activities.save(activity);

        gateway.searchFailure = new PlacesTimeoutException("timeout", null);
        Activity afterTimeout = useCase.execute(OWNER, trip.id(), activity.id());
        assertThat(afterTimeout.place()).isNull();
        assertThat(afterTimeout.placeLookupAttemptedAt()).isNull();
        assertThat(afterTimeout.canEnrichPlace()).isTrue();

        gateway.searchFailure = new PlacesUnavailableException("down");
        Activity afterUnavailable = useCase.execute(OWNER, trip.id(), activity.id());
        assertThat(afterUnavailable.placeLookupAttemptedAt()).isNull();
        assertThat(afterUnavailable.canEnrichPlace()).isTrue();
    }

    @Test
    void rejectsForeignOwner() {
        var trips = new InMemoryTripRepository();
        var activities = new InMemoryActivityRepository();
        var gateway = new StubPlacesGateway();
        var useCase = useCase(trips, activities, gateway);

        Trip trip = trip("Lisboa", "PT", "Portugal");
        trips.save(trip);
        Activity activity = activity(trip.id(), ActivityType.FOOD, "Café A Brasileira");
        activities.save(activity);

        AuthPrincipal intruder = new AuthPrincipal(UUID.randomUUID(), "intruder@example.com", "Intruder");
        assertThatThrownBy(() -> useCase.execute(intruder, trip.id(), activity.id()))
                .isInstanceOf(TripNotFoundException.class);
        assertThat(gateway.textQueries).isEmpty();
    }

    private static EnrichActivityPlaceUseCase useCase(
            TripRepository trips, ActivityRepository activities, PlacesGateway gateway) {
        return new EnrichActivityPlaceUseCase(
                trips,
                activities,
                new SearchPlacesUseCase(gateway),
                new GetPlaceDetailsUseCase(gateway),
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private static Trip trip(String destination, String countryCode, String countryName) {
        return new Trip(
                UUID.randomUUID(),
                OWNER_ID,
                "Viagem Teste",
                null,
                new TripCountry(countryCode, countryName),
                List.of(destination),
                DAY,
                DAY.plusDays(4),
                TripProfile.empty(),
                NOW,
                NOW,
                "BRL");
    }

    private static Activity activity(UUID tripId, ActivityType type, String title) {
        return new Activity(
                UUID.randomUUID(),
                tripId,
                type,
                null,
                title,
                null,
                DAY,
                DAY,
                null,
                null,
                null,
                ActivityStatus.IDEA,
                NOW,
                NOW,
                null);
    }

    private static Place place(String placeId, String displayName, String primaryType) {
        return new Place(
                placeId,
                displayName,
                "Rua Principal, 100",
                -22.33,
                -44.53,
                primaryType,
                List.of(primaryType),
                4.7,
                210,
                List.of("segunda-feira: 00:00 – 23:59"),
                "PRICE_LEVEL_MODERATE",
                null,
                "https://example.com",
                "+55 24 99999-9999",
                "https://maps.google.com/?cid=1",
                List.of());
    }

    private static final class StubPlacesGateway implements PlacesGateway {
        final List<String> textQueries = new java.util.ArrayList<>();
        final List<String> detailsQueries = new java.util.ArrayList<>();
        List<PlaceSearchResult> searchResults = List.of();
        final Map<String, Place> detailsById = new HashMap<>();
        RuntimeException searchFailure;

        @Override
        public List<PlacePrediction> autocomplete(PlaceAutocompleteQuery query) {
            return List.of();
        }

        @Override
        public List<PlaceSearchResult> searchText(PlaceTextSearchQuery query) {
            textQueries.add(query.textQuery());
            if (searchFailure != null) {
                throw searchFailure;
            }
            return searchResults;
        }

        @Override
        public List<PlaceSearchResult> searchNearby(PlaceNearbySearchQuery query) {
            return List.of();
        }

        @Override
        public Place getPlaceDetails(PlaceDetailsQuery query) {
            detailsQueries.add(query.placeId());
            return detailsById.get(query.placeId());
        }

        @Override
        public String photoUri(String photoName, int maxWidthPx) {
            return null;
        }
    }

    private static final class InMemoryTripRepository implements TripRepository {
        private final Map<UUID, Trip> storage = new HashMap<>();

        @Override
        public Trip save(Trip trip) {
            storage.put(trip.id(), trip);
            return trip;
        }

        @Override
        public Optional<Trip> findByIdAndOwner(UUID tripId, UUID ownerUserId) {
            return Optional.ofNullable(storage.get(tripId))
                    .filter(trip -> trip.ownerUserId().equals(ownerUserId));
        }

        @Override
        public Optional<Trip> findByIdAndOwnerForUpdate(UUID tripId, UUID ownerUserId) {
            return findByIdAndOwner(tripId, ownerUserId);
        }

        @Override
        public TripPage findPage(UUID ownerUserId, TripFilter filter, LocalDate today, int page, int size) {
            throw new UnsupportedOperationException();
        }

        @Override
        public boolean deleteByIdAndOwner(UUID tripId, UUID ownerUserId) {
            return false;
        }
    }

    private static final class InMemoryActivityRepository implements ActivityRepository {
        private final Map<UUID, Activity> storage = new HashMap<>();

        @Override
        public Activity save(Activity activity) {
            storage.put(activity.id(), activity);
            return activity;
        }

        @Override
        public Optional<Activity> findByIdAndTripId(UUID activityId, UUID tripId) {
            return Optional.ofNullable(storage.get(activityId))
                    .filter(activity -> activity.tripId().equals(tripId));
        }

        @Override
        public List<Activity> findAllByTripId(UUID tripId) {
            return storage.values().stream()
                    .filter(activity -> activity.tripId().equals(tripId))
                    .toList();
        }

        @Override
        public boolean deleteByIdAndTripId(UUID activityId, UUID tripId) {
            return false;
        }

        @Override
        public boolean hasRecordedCosts(UUID tripId) {
            return false;
        }

        @Override
        public long countOutsideDateRange(UUID tripId, LocalDate startDate, LocalDate endDate) {
            return 0;
        }

        @Override
        public List<PreviousPlaces.Source> findPlacedInOtherTrips(
                UUID ownerUserId, UUID excludedTripId, String countryCode, int limit) {
            return List.of();
        }
    }
}
