package com.poente.api.trips.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PreviousPlacesTest {

    private static final Instant OLD = Instant.parse("2025-05-14T10:00:00Z");
    private static final Instant NEW = Instant.parse("2026-02-01T10:00:00Z");

    private final Trip current = new Trip(
            UUID.randomUUID(),
            UUID.randomUUID(),
            "Lisboa e Porto",
            null,
            new TripCountry("PT", "Portugal"),
            List.of("Lisboa", "Porto"),
            LocalDate.of(2027, 9, 1),
            LocalDate.of(2027, 9, 5),
            TripProfile.empty(),
            NEW,
            NEW, null);

    @Test
    void ranksSharedDestinationThenCountryThenOthersNewestFirst() {
        List<PreviousPlaces.PreviousPlace> ranked = PreviousPlaces.rank(
                current,
                List.of(
                        source("paris", "FR", List.of("Paris"), NEW),
                        source("coimbra", "PT", List.of("Coimbra"), NEW),
                        source("cafe-old", "PT", List.of("  LISBOA "), OLD),
                        source("cafe-new", "PT", List.of("lisboa"), NEW)));

        assertThat(ranked)
                .extracting(place -> place.place().placeId())
                .containsExactly("cafe-new", "cafe-old", "coimbra", "paris");
        assertThat(ranked)
                .extracting(PreviousPlaces.PreviousPlace::match)
                .containsExactly(
                        PreviousPlaces.Match.DESTINATION,
                        PreviousPlaces.Match.DESTINATION,
                        PreviousPlaces.Match.COUNTRY,
                        PreviousPlaces.Match.OTHER);
    }

    @Test
    void matchesDestinationsIgnoringAccents() {
        Trip saoPaulo = new Trip(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "São Paulo",
                null,
                new TripCountry("BR", "Brasil"),
                List.of("São Paulo"),
                LocalDate.of(2027, 5, 1),
                LocalDate.of(2027, 5, 2),
                TripProfile.empty(),
                NEW,
                NEW, null);

        assertThat(PreviousPlaces.rank(saoPaulo, List.of(source("masp", "BR", List.of("sao paulo"), OLD))))
                .extracting(PreviousPlaces.PreviousPlace::match)
                .containsExactly(PreviousPlaces.Match.DESTINATION);
    }

    @Test
    void keepsOnePlacePerIdPreferringTheBestMatch() {
        List<PreviousPlaces.PreviousPlace> ranked = PreviousPlaces.rank(
                current,
                List.of(source("cafe", "FR", List.of("Paris"), NEW), source("cafe", "PT", List.of("Porto"), OLD)));

        assertThat(ranked).hasSize(1);
        assertThat(ranked.getFirst().match()).isEqualTo(PreviousPlaces.Match.DESTINATION);
    }

    @Test
    void capsTheListAtTheLimit() {
        List<PreviousPlaces.Source> sources = new ArrayList<>();
        for (int i = 0; i < PreviousPlaces.LIMIT + 5; i++) {
            sources.add(source("place-" + i, "PT", List.of("Lisboa"), NEW.minusSeconds(i)));
        }

        assertThat(PreviousPlaces.rank(current, sources)).hasSize(PreviousPlaces.LIMIT);
    }

    @Test
    void datesUndatedOpeningHoursWithTheLastSaveAndKeepsExistingDates() {
        ActivityPlace dated = place("dated", List.of("segunda-feira: 08:00 – 18:00"), LocalDate.of(2024, 1, 2));
        ActivityPlace noHours = place("no-hours", List.of(), null);

        List<PreviousPlaces.PreviousPlace> ranked = PreviousPlaces.rank(
                current,
                List.of(
                        source("undated", "PT", List.of("Lisboa"), OLD),
                        new PreviousPlaces.Source(dated, "Antiga", "PT", List.of("Lisboa"), NEW),
                        new PreviousPlaces.Source(noHours, "Antiga", "PT", List.of("Lisboa"), NEW)));

        assertThat(ranked)
                .extracting(place -> place.place().openingHoursAsOf())
                .containsExactlyInAnyOrder(LocalDate.of(2025, 5, 14), LocalDate.of(2024, 1, 2), null);
    }

    private static PreviousPlaces.Source source(
            String placeId, String countryCode, List<String> destinations, Instant usedAt) {
        return new PreviousPlaces.Source(
                place(placeId, List.of("segunda-feira: 08:00 – 18:00"), null),
                "Viagem " + placeId,
                countryCode,
                destinations,
                usedAt);
    }

    private static ActivityPlace place(String placeId, List<String> hours, LocalDate asOf) {
        return new ActivityPlace(
                placeId, "Lugar " + placeId, null, null, null, null, List.of(), null, null, hours, null, null, null,
                null, null, asOf);
    }
}
