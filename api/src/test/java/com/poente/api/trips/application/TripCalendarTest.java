package com.poente.api.trips.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class TripCalendarTest {

    @Test
    void prefersClientDateWhenSupplied() {
        Clock clock = Clock.fixed(Instant.parse("2027-01-01T12:00:00Z"), ZoneOffset.UTC);
        TripCalendar calendar = new TripCalendar(clock, "America/Sao_Paulo");

        LocalDate clientDate = LocalDate.of(2028, 5, 20);
        assertThat(calendar.resolve(clientDate)).isEqualTo(clientDate);
    }

    @Test
    void resolvesCurrentDateInConfiguredFallbackZoneWhenClientDateIsNull() {
        // 2027-01-01 01:00 UTC is still 2026-12-31 22:00 in America/Sao_Paulo (UTC-3)
        Clock clock = Clock.fixed(Instant.parse("2027-01-01T01:00:00Z"), ZoneOffset.UTC);
        TripCalendar calendar = new TripCalendar(clock, "America/Sao_Paulo");

        assertThat(calendar.resolve(null)).isEqualTo(LocalDate.of(2026, 12, 31));

        TripCalendar utcCalendar = new TripCalendar(clock, "UTC");
        assertThat(utcCalendar.resolve(null)).isEqualTo(LocalDate.of(2027, 1, 1));
    }
}
