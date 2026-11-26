package com.poente.api.trips.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class TripStatusTest {

    private static final LocalDate START = LocalDate.of(2027, 3, 10);
    private static final LocalDate END = LocalDate.of(2027, 3, 20);

    @Test
    void isFutureUntilTheDayBeforeStart() {
        assertThat(TripStatus.of(START, END, START.minusDays(1))).isEqualTo(TripStatus.FUTURE);
        assertThat(TripStatus.of(START, END, START.minusYears(1))).isEqualTo(TripStatus.FUTURE);
    }

    @Test
    void isActiveOnInclusiveBoundariesAndInBetween() {
        assertThat(TripStatus.of(START, END, START)).isEqualTo(TripStatus.ACTIVE);
        assertThat(TripStatus.of(START, END, START.plusDays(5))).isEqualTo(TripStatus.ACTIVE);
        assertThat(TripStatus.of(START, END, END)).isEqualTo(TripStatus.ACTIVE);
    }

    @Test
    void isPastFromTheDayAfterEnd() {
        assertThat(TripStatus.of(START, END, END.plusDays(1))).isEqualTo(TripStatus.PAST);
    }

    @Test
    void singleDayTripIsActiveOnlyOnThatDay() {
        assertThat(TripStatus.of(START, START, START.minusDays(1))).isEqualTo(TripStatus.FUTURE);
        assertThat(TripStatus.of(START, START, START)).isEqualTo(TripStatus.ACTIVE);
        assertThat(TripStatus.of(START, START, START.plusDays(1))).isEqualTo(TripStatus.PAST);
    }

    @Test
    void handlesLeapDayAndYearBoundaries() {
        LocalDate leapDay = LocalDate.of(2028, 2, 29);
        assertThat(TripStatus.of(leapDay, leapDay, LocalDate.of(2028, 2, 28))).isEqualTo(TripStatus.FUTURE);
        assertThat(TripStatus.of(leapDay, leapDay, LocalDate.of(2028, 3, 1))).isEqualTo(TripStatus.PAST);

        LocalDate newYearsEve = LocalDate.of(2027, 12, 31);
        LocalDate newYearsDay = LocalDate.of(2028, 1, 1);
        assertThat(TripStatus.of(newYearsEve, newYearsDay, newYearsDay)).isEqualTo(TripStatus.ACTIVE);
        assertThat(TripStatus.of(newYearsEve, newYearsDay, newYearsDay.plusDays(1)))
                .isEqualTo(TripStatus.PAST);
    }

    @Test
    void filterParsesOnlyLowercaseWireValues() {
        assertThat(TripFilter.fromValue("all")).isEqualTo(TripFilter.ALL);
        assertThat(TripFilter.fromValue("active")).isEqualTo(TripFilter.ACTIVE);
        assertThat(TripFilter.fromValue("future")).isEqualTo(TripFilter.FUTURE);
        assertThat(TripFilter.fromValue("past")).isEqualTo(TripFilter.PAST);
        assertThatThrownBy(() -> TripFilter.fromValue("ACTIVE")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> TripFilter.fromValue("soon"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
