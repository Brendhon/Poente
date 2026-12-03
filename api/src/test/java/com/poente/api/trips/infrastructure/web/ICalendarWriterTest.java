package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.poente.api.trips.application.TripCalendarSubscriptionUseCase.Feed;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityStatus;
import com.poente.api.trips.domain.ActivityType;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ICalendarWriterTest {
    @Test
    void writesAValidCalendarWithoutAddingAnEventToAnEmptyItinerary() {
        assertThat(write("Lisboa", "Europe/Lisbon"))
                .contains("BEGIN:VTIMEZONE\r\nTZID:Etc/UTC\r\nBEGIN:STANDARD\r\n")
                .contains("END:STANDARD\r\nEND:VTIMEZONE\r\nEND:VCALENDAR\r\n")
                .doesNotContain("BEGIN:VEVENT");
    }

    @Test
    void serializesDatesWithoutChangingTheirLocalDayAndUsesInclusiveTripDates() {
        var allDay = event("Passeio", "2030-06-01", "2030-06-02", null, null);
        var startsOnly = event("Chegada", "2030-06-01", "2030-06-01", "09:00", null);
        var startsOnlyMultiDay = event("Travessia", "2030-06-01", "2030-06-02", "09:00", null);
        var scheduled = event("Trem", "2030-06-01", "2030-06-02", "22:00", "07:00");
        String calendar = write("Lisboa", "Europe/Lisbon", allDay, startsOnly, startsOnlyMultiDay, scheduled);

        assertThat(calendar).contains(
                "DTSTART;VALUE=DATE:20300601\r\nDTEND;VALUE=DATE:20300603\r\nSUMMARY:Passeio",
                "DTSTART:20300601T080000Z\r\nDTEND:20300601T090000Z\r\nSUMMARY:Chegada",
                "DTSTART:20300601T080000Z\r\nDTEND:20300602T230000Z\r\nSUMMARY:Travessia",
                "DTSTART:20300601T210000Z\r\nDTEND:20300602T060000Z\r\nSUMMARY:Trem");
    }

    @Test
    void preservesPositiveDurationAcrossSpringGapAndUsesFirstOffsetDuringAutumnOverlap() {
        var spring = event("Verão", "2026-03-29", "2026-03-29", "02:30", "03:00");
        var autumn = event("Inverno", "2026-10-25", "2026-10-25", "02:30", "03:00");

        assertThat(write("Paris", "Europe/Paris", spring, autumn)).contains(
                "DTSTART:20260329T013000Z\r\nDTEND:20260329T020000Z\r\nSUMMARY:Verão",
                "DTSTART:20261025T003000Z\r\nDTEND:20261025T020000Z\r\nSUMMARY:Inverno");
    }

    @Test
    void escapesTextAndFoldsUtf8WithoutSplittingCharactersOrAllowingPropertyInjection() {
        String title = "Café ".repeat(18) + "🗺️, manhã; depois \\ noite\r\nBEGIN:VEVENT";
        String calendar = write("Viagem, férias", "UTC", event(title, "2030-06-01", "2030-06-01", null, null));

        assertThat(calendar).startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")
                .endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n")
                .doesNotContain("\uFFFD")
                .containsOnlyOnce("\r\nBEGIN:VEVENT\r\n");
        assertThat(calendar.split("\r\n")).allSatisfy(line ->
                assertThat(line.getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(75));
        assertThat(calendar.replace("\r\n ", "")).contains(
                "X-WR-CALNAME:Viagem\\, férias\r\n",
                "SUMMARY:" + "Café ".repeat(18) + "🗺️\\, manhã\\; depois \\\\ noite\\nBEGIN:VEVENT\r\n");
    }

    @Test
    void appliesTheZoneRevisionOnlyToEventsWithTimes() {
        var timed = event("Trem", "2030-06-01", "2030-06-01", "09:00", null);
        var allDay = event("Praia", "2030-06-02", "2030-06-02", null, null);
        var feed = new Feed("Lisboa", ZoneId.of("Europe/Lisbon"), Instant.parse("2026-12-04T19:00:00Z"), List.of(timed, allDay));
        String calendar = new String(ICalendarWriter.write(feed), StandardCharsets.UTF_8);

        assertThat(calendar).contains("UID:" + timed.id() + "@poente\r\nDTSTAMP:20261204T190000Z",
                "UID:" + allDay.id() + "@poente\r\nDTSTAMP:20261201T130000Z");
    }

    private static String write(String trip, String zone, Activity... activities) {
        return new String(ICalendarWriter.write(new Feed(trip, ZoneId.of(zone), Instant.EPOCH, List.of(activities))),
                StandardCharsets.UTF_8);
    }

    private static Activity event(String title, String startDate, String endDate, String startTime, String endTime) {
        var stamp = Instant.parse("2026-12-01T13:00:00Z");
        return new Activity(UUID.randomUUID(), UUID.randomUUID(), ActivityType.LEISURE, null, title, null,
                LocalDate.parse(startDate), LocalDate.parse(endDate),
                startTime == null ? null : LocalTime.parse(startTime), endTime == null ? null : LocalTime.parse(endTime),
                null, ActivityStatus.IDEA, stamp, stamp, null);
    }
}
