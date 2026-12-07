package com.poente.api.trips.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ActivityTest {

    private static final Instant NOW = Instant.parse("2027-01-10T12:00:00Z");
    private static final LocalDate DAY = LocalDate.of(2027, 3, 11);

    @Test
    void supportsAllFiveCategoriesAndValidSubTypes() {
        assertThat(ActivityType.fromWire("accommodation").allowsSubType("hotel")).isTrue();
        assertThat(ActivityType.fromWire("transportation").allowsSubType("airport")).isTrue();
        assertThat(ActivityType.fromWire("food").allowsSubType("restaurant")).isTrue();
        assertThat(ActivityType.fromWire("leisure").allowsSubType("museum")).isTrue();
        assertThat(ActivityType.fromWire("other").allowsSubType("pharmacy")).isTrue();

        assertThatThrownBy(() -> activity(ActivityType.FOOD, "hotel", "Almoço", DAY, DAY, null, null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("subType");
    }

    @Test
    void validatesTitlePlaceDatesAndTimes() {
        ActivityPlace place = new ActivityPlace(
                "ChIJ123",
                "Museu do Prado",
                "Madrid",
                40.4137,
                -3.6921,
                "museum",
                List.of("museum"),
                4.8,
                1000,
                List.of("segunda-feira: 10:00 – 20:00"),
                "PRICE_LEVEL_MODERATE",
                new ActivityPlace.PriceRange(
                        new ActivityPlace.Money("EUR", new BigDecimal("15")), null),
                "https://www.museodelprado.es",
                "+34 913 30 28 00",
                "https://maps.google.com/?cid=123",
                null);

        Activity timed = activity(
                ActivityType.LEISURE,
                "museum",
                "  Museu do Prado  ",
                place,
                DAY,
                DAY,
                LocalTime.of(10, 0, 45),
                LocalTime.of(12, 30, 15));
        assertThat(timed.title()).isEqualTo("Museu do Prado");
        assertThat(timed.startTime()).isEqualTo(LocalTime.of(10, 0));
        assertThat(timed.endTime()).isEqualTo(LocalTime.of(12, 30));
        assertThat(timed.durationMinutes()).isEqualTo(150);

        Activity startOnly = activity(ActivityType.FOOD, "cafe", "Café", DAY, DAY, LocalTime.of(9, 0), null);
        assertThat(startOnly.durationMinutes()).isZero();

        Activity overnight = activity(
                ActivityType.ACCOMMODATION,
                "hotel",
                "Hotel Central",
                DAY,
                DAY.plusDays(2),
                LocalTime.of(15, 0),
                LocalTime.of(11, 0));
        assertThat(overnight.isMultiDay()).isTrue();
        assertThat(overnight.isBannerItem()).isTrue();
        assertThat(overnight.durationMinutes()).isZero();

        Activity sameDayHotel = activity(
                ActivityType.ACCOMMODATION,
                "hotel",
                "Day Use Hotel",
                DAY,
                DAY,
                LocalTime.of(10, 0),
                LocalTime.of(18, 0));
        assertThat(sameDayHotel.isBannerItem()).isTrue();
        assertThat(sameDayHotel.durationMinutes()).isZero();

        assertThatThrownBy(() -> activity(ActivityType.FOOD, null, "  ", DAY, DAY, null, null))
                .isInstanceOf(InvalidActivityException.class);
        assertThatThrownBy(() -> activity(ActivityType.FOOD, null, "Jantar", DAY, DAY, null, LocalTime.of(20, 0)))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("endTime requires startTime");
        assertThatThrownBy(() -> activity(
                        ActivityType.FOOD, null, "Jantar", DAY, DAY, LocalTime.of(20, 0), LocalTime.of(20, 0)))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("after startTime");
        assertThatThrownBy(() -> activity(
                        ActivityType.FOOD, null, "Jantar", DAY, DAY, LocalTime.of(20, 0), LocalTime.of(19, 0)))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("after startTime");
        assertThatThrownBy(() -> activity(ActivityType.FOOD, null, "Jantar", DAY.plusDays(1), DAY, null, null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("endDate");
        assertThatThrownBy(() -> new Activity(
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        ActivityType.FOOD,
                        null,
                        "Jantar",
                        null,
                        DAY,
                        DAY,
                        null,
                        null,
                        "x".repeat(2001),
                        null,
                        NOW,
                        NOW, null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("notes");
    }

    @Test
    void validatesPlaceSnapshotInvariants() {
        assertThatThrownBy(() -> new ActivityPlace(
                        "ChIJ123",
                        "Lugar",
                        null,
                        40.0,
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
                        null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("latitude");

        assertThatThrownBy(() -> new ActivityPlace(
                        "ChIJ123",
                        "Lugar",
                        null,
                        null,
                        null,
                        null,
                        Arrays.asList("museum", null),
                        null,
                        null,
                        List.of(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("place.types");

        assertThatThrownBy(() -> new ActivityPlace(
                        "ChIJ123",
                        "Lugar",
                        null,
                        null,
                        null,
                        null,
                        List.of(),
                        5.5,
                        null,
                        List.of(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("rating");

        assertThatThrownBy(() -> new ActivityPlace(
                        "ChIJ123",
                        "Lugar",
                        null,
                        null,
                        null,
                        null,
                        List.of(),
                        null,
                        -1,
                        List.of(),
                        null,
                        null,
                        null,
                        null,
                        null,
                        null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("userRatingCount");

        assertThatThrownBy(() -> new ActivityPlace(
                        "ChIJ123",
                        "Lugar",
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
                        "javascript:alert(1)",
                        null,
                        null,
                        null))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("http or https");
    }

    @Test
    void enforcesTripDateBounds() {
        Activity valid = activity(ActivityType.LEISURE, null, "Passeio", DAY, DAY.plusDays(1), null, null);
        valid.ensureWithinTripDates(DAY, DAY.plusDays(1));

        assertThatThrownBy(() -> valid.ensureWithinTripDates(DAY.plusDays(1), DAY.plusDays(3)))
                .isInstanceOf(InvalidActivityException.class)
                .hasMessageContaining("within trip range");
    }

    @Test
    void tracksPlaceEnrichmentEligibilityAcrossDetailsEdits() {
        Activity eligible = activity(ActivityType.FOOD, null, "Café Central", DAY, DAY, null, null);
        assertThat(eligible.canEnrichPlace()).isTrue();

        Activity ineligible = activity(ActivityType.OTHER, null, "Farmácia", DAY, DAY, null, null);
        assertThat(ineligible.canEnrichPlace()).isFalse();

        Activity attempted = eligible.withPlaceLookupAttempted(NOW.plusSeconds(30));
        assertThat(attempted.canEnrichPlace()).isFalse();

        Activity renamed = attempted.withDetails(
                ActivityType.FOOD, null, "Bistrô Novo", null, DAY, DAY, null, null, null, NOW.plusSeconds(60), null);
        assertThat(renamed.canEnrichPlace()).isTrue();

        ActivityPlace place = new ActivityPlace(
                "ChIJ123", "Bistrô Novo", null, null, null, "restaurant", List.of(),
                null, null, List.of(), null, null, null, null, null, null);
        Activity enriched = renamed.withEnrichedPlace(place, "restaurant", NOW.plusSeconds(90));
        assertThat(enriched.canEnrichPlace()).isFalse();
        assertThat(enriched.subType()).isEqualTo("restaurant");

        Activity unlinked = enriched.withDetails(
                ActivityType.FOOD, null, "Bistrô Novo", null, DAY, DAY, null, null, null, NOW.plusSeconds(120), null);
        assertThat(unlinked.canEnrichPlace()).isFalse();
    }

    @Test
    void shiftsDatesWhilePreservingTimesAndMetadata() {
        Activity original = new Activity(
                UUID.randomUUID(),
                UUID.randomUUID(),
                ActivityType.LEISURE,
                "museum",
                "Museu",
                null,
                DAY,
                DAY.plusDays(2),
                LocalTime.of(9, 30),
                LocalTime.of(12, 0),
                "Levar ingresso",
                ActivityStatus.BOOKED,
                NOW,
                NOW,
                new BigDecimal("120.50"));

        assertThat(original.shiftDays(0, NOW.plusSeconds(60))).isSameAs(original);

        Instant shiftedAt = NOW.plusSeconds(300);
        Activity shifted = original.shiftDays(-5, shiftedAt);
        assertThat(shifted.startDate()).isEqualTo(DAY.minusDays(5));
        assertThat(shifted.endDate()).isEqualTo(DAY.minusDays(3));
        assertThat(shifted.startTime()).isEqualTo(LocalTime.of(9, 30));
        assertThat(shifted.endTime()).isEqualTo(LocalTime.of(12, 0));
        assertThat(shifted.notes()).isEqualTo("Levar ingresso");
        assertThat(shifted.status()).isEqualTo(ActivityStatus.BOOKED);
        assertThat(shifted.costAmount()).isEqualByComparingTo("120.50");
        assertThat(shifted.updatedAt()).isEqualTo(shiftedAt);
    }

    private static Activity activity(
            ActivityType type,
            String subType,
            String title,
            LocalDate startDate,
            LocalDate endDate,
            LocalTime startTime,
            LocalTime endTime) {
        return activity(type, subType, title, null, startDate, endDate, startTime, endTime);
    }

    private static Activity activity(
            ActivityType type,
            String subType,
            String title,
            ActivityPlace place,
            LocalDate startDate,
            LocalDate endDate,
            LocalTime startTime,
            LocalTime endTime) {
        return new Activity(
                UUID.randomUUID(),
                UUID.randomUUID(),
                type,
                subType,
                title,
                place,
                startDate,
                endDate,
                startTime,
                endTime,
                null,
                null,
                NOW,
                NOW, null);
    }
}
