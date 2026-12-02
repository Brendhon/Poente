package com.poente.api.trips.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TripItineraryTest {

    private static final Instant BASE_TIME = Instant.parse("2027-01-10T10:00:00Z");
    private static final LocalDate DAY_1 = LocalDate.of(2027, 3, 10);
    private static final LocalDate DAY_2 = LocalDate.of(2027, 3, 11);
    private static final LocalDate DAY_3 = LocalDate.of(2027, 3, 12);

    @Test
    void groupsBannersUntimedAndTimedActivitiesWithDurationAndConflicts() {
        UUID tripId = UUID.randomUUID();
        Trip trip = new Trip(
                tripId,
                UUID.randomUUID(),
                "Lisboa",
                null,
                new TripCountry("PT", "Portugal"),
                List.of("Lisboa"),
                DAY_1,
                DAY_3,
                TripProfile.empty(),
                BASE_TIME,
                BASE_TIME, null);

        Activity hotel = activity(
                tripId,
                ActivityType.ACCOMMODATION,
                "Hotel Chiado",
                DAY_1,
                DAY_2,
                LocalTime.of(15, 0),
                LocalTime.of(11, 0),
                1);
        Activity singleDayAccommodation = activity(
                tripId,
                ActivityType.ACCOMMODATION,
                "Hotel Aeroporto",
                DAY_3,
                DAY_3,
                LocalTime.of(14, 0),
                LocalTime.of(22, 0),
                2);
        Activity multiDayTour = activity(
                tripId, ActivityType.LEISURE, "Passeio Serra", DAY_1, DAY_2, null, null, 3);
        Activity untimed = activity(
                tripId, ActivityType.OTHER, "Comprar chip eSIM", DAY_1, DAY_1, null, null, 4);
        Activity morningLong = activity(
                tripId, ActivityType.LEISURE, "City tour completo", DAY_1, DAY_1, LocalTime.of(9, 0), LocalTime.of(12, 0), 5);
        Activity museum = activity(
                tripId, ActivityType.LEISURE, "Museu", DAY_1, DAY_1, LocalTime.of(10, 0), LocalTime.of(11, 0), 6);
        Activity lunch = activity(
                tripId, ActivityType.FOOD, "Almoço", DAY_1, DAY_1, LocalTime.of(12, 0), LocalTime.of(13, 0), 7);
        Activity coffeeStartOnly = activity(
                tripId, ActivityType.FOOD, "Café", DAY_1, DAY_1, LocalTime.of(14, 0), null, 8);

        TripItinerary itinerary = TripItinerary.assemble(
                trip, List.of(coffeeStartOnly, lunch, museum, morningLong, untimed, multiDayTour, singleDayAccommodation, hotel), 0);

        assertThat(itinerary.days()).hasSize(3);

        ItineraryDay d1 = itinerary.days().get(0);
        assertThat(d1.dayNumber()).isEqualTo(1);
        assertThat(d1.date()).isEqualTo(DAY_1);
        assertThat(d1.banners()).extracting(Activity::id).containsExactly(hotel.id(), multiDayTour.id());
        assertThat(d1.untimedItems()).extracting(Activity::id).containsExactly(untimed.id());
        assertThat(d1.timedItems())
                .extracting(item -> item.activity().id())
                .containsExactly(morningLong.id(), museum.id(), lunch.id(), coffeeStartOnly.id());
        // 180 + 60 + 60 + 0 = 300 min (excludes accommodation, multi-day banner, and untimed)
        assertThat(d1.dailyDurationMinutes()).isEqualTo(300);
        assertThat(d1.hasTimeConflicts()).isTrue();
        assertThat(d1.timedItems().get(0).hasTimeConflict()).isTrue();
        assertThat(d1.timedItems().get(0).conflictingActivityIds()).containsExactly(museum.id());
        assertThat(d1.timedItems().get(1).hasTimeConflict()).isTrue();
        assertThat(d1.timedItems().get(1).conflictingActivityIds()).containsExactly(morningLong.id());
        // 12:00 end -> 12:00 start is back-to-back, not a conflict
        assertThat(d1.timedItems().get(2).hasTimeConflict()).isFalse();
        assertThat(d1.timedItems().get(3).hasTimeConflict()).isFalse();

        ItineraryDay d2 = itinerary.days().get(1);
        assertThat(d2.dayNumber()).isEqualTo(2);
        assertThat(d2.banners()).extracting(Activity::id).containsExactly(hotel.id(), multiDayTour.id());
        assertThat(d2.untimedItems()).isEmpty();
        assertThat(d2.timedItems()).isEmpty();
        assertThat(d2.dailyDurationMinutes()).isZero();
        assertThat(d2.hasTimeConflicts()).isFalse();

        ItineraryDay d3 = itinerary.days().get(2);
        assertThat(d3.dayNumber()).isEqualTo(3);
        assertThat(d3.banners()).extracting(Activity::id).containsExactly(singleDayAccommodation.id());
        assertThat(d3.timedItems()).isEmpty();
        assertThat(d3.dailyDurationMinutes()).isZero();
        assertThat(d3.hasTimeConflicts()).isFalse();
    }

    @Test
    void handlesEmptyTripStartOnlyConflictsEncompassingOverlapAndTieBreaking() {
        UUID tripId = UUID.randomUUID();
        Trip trip = new Trip(
                tripId,
                UUID.randomUUID(),
                "Porto",
                null,
                new TripCountry("PT", "Portugal"),
                List.of("Porto"),
                DAY_1,
                DAY_2,
                TripProfile.empty(),
                BASE_TIME,
                BASE_TIME, null);

        TripItinerary empty = TripItinerary.assemble(trip, List.of(), 0);
        assertThat(empty.days()).hasSize(2);
        assertThat(empty.days()).allSatisfy(day -> {
            assertThat(day.banners()).isEmpty();
            assertThat(day.untimedItems()).isEmpty();
            assertThat(day.timedItems()).isEmpty();
            assertThat(day.dailyDurationMinutes()).isZero();
            assertThat(day.hasTimeConflicts()).isFalse();
        });

        // Day 1: encompassing overlap (A 09:00-13:00 overlaps B 10:00-11:00 and C 11:30-12:30; B and C do not overlap)
        Activity a = activity(tripId, ActivityType.LEISURE, "A", DAY_1, DAY_1, LocalTime.of(9, 0), LocalTime.of(13, 0), 1);
        Activity b = activity(tripId, ActivityType.LEISURE, "B", DAY_1, DAY_1, LocalTime.of(10, 0), LocalTime.of(11, 0), 2);
        Activity c = activity(tripId, ActivityType.FOOD, "C", DAY_1, DAY_1, LocalTime.of(11, 30), LocalTime.of(12, 30), 3);

        // Day 2: start-only conflicts (same startTime, plus timed item overlapping start-only)
        Activity s1 = activity(tripId, ActivityType.FOOD, "S1", DAY_2, DAY_2, LocalTime.of(10, 0), null, 4);
        Activity s2 = activity(tripId, ActivityType.OTHER, "S2", DAY_2, DAY_2, LocalTime.of(10, 0), LocalTime.of(11, 0), 5);

        TripItinerary itinerary = TripItinerary.assemble(trip, List.of(c, b, a, s2, s1), 0);

        ItineraryDay d1 = itinerary.days().get(0);
        assertThat(d1.timedItems().get(0).conflictingActivityIds()).containsExactly(b.id(), c.id());
        assertThat(d1.timedItems().get(1).conflictingActivityIds()).containsExactly(a.id());
        assertThat(d1.timedItems().get(2).conflictingActivityIds()).containsExactly(a.id());

        ItineraryDay d2 = itinerary.days().get(1);
        assertThat(d2.hasTimeConflicts()).isTrue();
        // s2 (has endTime) sorts before s1 (endTime null) at the same 10:00 startTime
        assertThat(d2.timedItems())
                .extracting(item -> item.activity().id())
                .containsExactly(s2.id(), s1.id());
        assertThat(d2.timedItems().get(0).conflictingActivityIds()).containsExactly(s1.id());
        assertThat(d2.timedItems().get(1).conflictingActivityIds()).containsExactly(s2.id());
    }

    private static Activity activity(
            UUID tripId,
            ActivityType type,
            String title,
            LocalDate startDate,
            LocalDate endDate,
            LocalTime startTime,
            LocalTime endTime,
            int orderSeconds) {
        Instant createdAt = BASE_TIME.plusSeconds(orderSeconds);
        return new Activity(
                UUID.randomUUID(),
                tripId,
                type,
                null,
                title,
                null,
                startDate,
                endDate,
                startTime,
                endTime,
                null,
                null,
                createdAt,
                createdAt, null);
    }
}
