package com.poente.api.trips.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TripTest {

    private static final LocalDate START = LocalDate.of(2027, 3, 10);
    private static final LocalDate END = LocalDate.of(2027, 3, 20);
    private static final TripCountry PORTUGAL = new TripCountry("PT", "Portugal");

    @Test
    void normalizesTextFieldsAndDefaultsDestinations() {
        Trip trip = trip("  Férias  ", "   ", null, START, END);

        assertThat(trip.name()).isEqualTo("Férias");
        assertThat(trip.description()).isNull();
        assertThat(trip.destinations()).isEmpty();

        Trip withDestinations = trip("Férias", null, List.of(" Lisboa ", "Porto"), START, END);
        assertThat(withDestinations.destinations()).containsExactly("Lisboa", "Porto");
    }

    @Test
    void acceptsSameDayTripAndRejectsEndBeforeStart() {
        assertThat(trip("Bate-volta", null, null, START, START).endDate()).isEqualTo(START);

        assertThatThrownBy(() -> trip("Férias", null, null, START, START.minusDays(1)))
                .isInstanceOf(InvalidTripException.class)
                .hasMessageContaining("endDate");
        assertThatThrownBy(() -> trip("Férias", null, null, null, END)).isInstanceOf(InvalidTripException.class);
    }

    @Test
    void enforcesNameAndDescriptionLengths() {
        assertThat(trip("abc", null, null, START, END).name()).isEqualTo("abc");
        assertThat(trip("a".repeat(100), "d".repeat(10), null, START, END).description())
                .hasSize(10);
        assertThat(trip("abc", "d".repeat(1000), null, START, END).description()).hasSize(1000);

        assertThatThrownBy(() -> trip("  ab  ", null, null, START, END)).isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> trip("a".repeat(101), null, null, START, END))
                .isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> trip("Férias", "curta", null, START, END)).isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> trip("Férias", "d".repeat(1001), null, START, END))
                .isInstanceOf(InvalidTripException.class);
    }

    @Test
    void enforcesDestinationLimits() {
        assertThat(trip("Férias", null, Collections.nCopies(20, "Lisboa"), START, END).destinations())
                .hasSize(20);

        assertThatThrownBy(() -> trip("Férias", null, Collections.nCopies(21, "Lisboa"), START, END))
                .isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> trip("Férias", null, List.of("Lisboa", "  "), START, END))
                .isInstanceOf(InvalidTripException.class);
        List<String> withNull = new ArrayList<>();
        withNull.add(null);
        assertThatThrownBy(() -> trip("Férias", null, withNull, START, END)).isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> trip("Férias", null, List.of("x".repeat(101)), START, END))
                .isInstanceOf(InvalidTripException.class);
    }

    @Test
    void countryRequiresKnownUppercaseIsoCodeAndName() {
        assertThat(new TripCountry("BR", " Brasil ").name()).isEqualTo("Brasil");

        assertThatThrownBy(() -> new TripCountry("br", "Brasil")).isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> new TripCountry("ZZ", "Nowhere")).isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> new TripCountry("BRA", "Brasil")).isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> new TripCountry("BR", " ")).isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> trip(null)).isInstanceOf(InvalidTripException.class);
    }

    @Test
    void withDetailsKeepsIdentityOwnerAndCreationTime() {
        Trip original = trip("Férias", null, null, START, END);
        Instant later = original.createdAt().plusSeconds(60);
        TripProfile newProfile = new TripProfile(
                4,
                GroupComposition.FRIENDS,
                BudgetTier.MODERATE,
                TripPace.INTENSE,
                List.of("adventure", "gastronomy"),
                "Evitar passeios muito cedo");

        Trip updated = original.withDetails(
                "Novo nome",
                "Descrição atualizada",
                new TripCountry("ES", "Espanha"),
                List.of("Madri"),
                END,
                END,
                newProfile,
                later,
                original.defaultCurrency());

        assertThat(updated.id()).isEqualTo(original.id());
        assertThat(updated.ownerUserId()).isEqualTo(original.ownerUserId());
        assertThat(updated.createdAt()).isEqualTo(original.createdAt());
        assertThat(updated.updatedAt()).isEqualTo(later);
        assertThat(updated.name()).isEqualTo("Novo nome");
        assertThat(updated.country().code()).isEqualTo("ES");
        assertThat(updated.profile()).isEqualTo(newProfile);
        assertThat(updated.status(END)).isEqualTo(TripStatus.ACTIVE);
    }

    private static Trip trip(String name, String description, List<String> destinations, LocalDate start, LocalDate end) {
        Instant now = Instant.parse("2027-01-01T12:00:00Z");
        return new Trip(
                UUID.randomUUID(),
                UUID.randomUUID(),
                name,
                description,
                PORTUGAL,
                destinations,
                start,
                end,
                null,
                now,
                now, null);
    }

    private static Trip trip(TripCountry country) {
        Instant now = Instant.parse("2027-01-01T12:00:00Z");
        return new Trip(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Férias",
                null,
                country,
                null,
                START,
                END,
                null,
                now,
                now, null);
    }
}
