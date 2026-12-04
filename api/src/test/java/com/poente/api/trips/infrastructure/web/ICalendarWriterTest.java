package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.poente.api.trips.application.TripCalendarSubscriptionUseCase.Feed;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityPlace;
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

    @Test
    void writesLocationAndGeoOnlyForActivitiesWithAPlace() {
        var full = event("Museu", place("Museu do Prado", "Calle de Ruiz de Alarcón, 23, Madrid", 40.4138, -3.6921, null), null);
        var nameOnly = event("Mirante", place("Miradouro", null, null, null, null), null);
        var tiny = event("Meridiano", place("Ponto zero", null, 0.00001, -0.00002, null), null);
        var address = event("Hotel", place("R. Augusta 100", "R. Augusta 100, 1100-053 Lisboa", null, null, null), null);
        var none = event("Livre", null, null);
        String calendar = write("Madri", "Europe/Madrid", full, nameOnly, tiny, address, none);

        assertThat(calendar.replace("\r\n ", "")).contains(
                "SUMMARY:Museu\r\nLOCATION:Museu do Prado\\, Calle de Ruiz de Alarcón\\, 23\\, Madrid\r\n"
                        + "GEO:40.4138;-3.6921\r\nEND:VEVENT",
                "SUMMARY:Mirante\r\nLOCATION:Miradouro\r\nEND:VEVENT",
                "GEO:0.00001;-0.00002\r\n",
                "LOCATION:R. Augusta 100\\, 1100-053 Lisboa\r\nEND:VEVENT",
                "SUMMARY:Livre\r\nEND:VEVENT");
        assertThat(calendar).doesNotContain("E-5", "GEO:40.4138\\;");
    }

    @Test
    void describesNotesAndTheMapsLinkWithEscapingAndOmitsAnEmptyDescription() {
        String maps = "https://maps.google.com/?cid=123";
        var both = event("Jantar", place("Tasca", null, null, null, maps), "Reservar; levar casaco, \\ ok\r\nMesa 4");
        var notesOnly = event("Praia", null, "Protetor solar");
        var linkOnly = event("Feira", place("Mercado", null, null, null, maps), null);
        var neither = event("Livre", null, null);
        String calendar = write("Lisboa", "Europe/Lisbon", both, notesOnly, linkOnly, neither).replace("\r\n ", "");

        assertThat(calendar).contains(
                "DESCRIPTION:Reservar\\; levar casaco\\, \\\\ ok\\nMesa 4\\n\\n" + maps + "\r\n",
                "SUMMARY:Praia\r\nDESCRIPTION:Protetor solar\r\nEND:VEVENT",
                "LOCATION:Mercado\r\nDESCRIPTION:" + maps + "\r\nEND:VEVENT",
                "SUMMARY:Livre\r\nEND:VEVENT");
    }

    @Test
    void foldsALongMultibyteAddressWithoutSplittingCharacters() {
        String address = "Rua do Comércio, ".repeat(12) + "Coração 🗺️ São João";
        String calendar = write("Porto", "Europe/Lisbon",
                event("Passeio", place("Ribeira", address, 41.1406, -8.6110, null), null));

        assertThat(calendar).doesNotContain("\uFFFD");
        assertThat(calendar.split("\r\n")).allSatisfy(line ->
                assertThat(line.getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(75));
        assertThat(calendar.replace("\r\n ", ""))
                .contains("LOCATION:Ribeira\\, " + address.replace(",", "\\,") + "\r\nGEO:41.1406;-8.611\r\n");
    }

    private static String write(String trip, String zone, Activity... activities) {
        return new String(ICalendarWriter.write(new Feed(trip, ZoneId.of(zone), Instant.EPOCH, List.of(activities))),
                StandardCharsets.UTF_8);
    }

    private static Activity event(String title, String startDate, String endDate, String startTime, String endTime) {
        return event(title, startDate, endDate, startTime, endTime, null, null);
    }

    private static Activity event(String title, ActivityPlace place, String notes) {
        return event(title, "2030-06-01", "2030-06-01", null, null, place, notes);
    }

    private static Activity event(String title, String startDate, String endDate, String startTime, String endTime,
            ActivityPlace place, String notes) {
        var stamp = Instant.parse("2026-12-01T13:00:00Z");
        return new Activity(UUID.randomUUID(), UUID.randomUUID(), ActivityType.LEISURE, null, title, place,
                LocalDate.parse(startDate), LocalDate.parse(endDate),
                startTime == null ? null : LocalTime.parse(startTime), endTime == null ? null : LocalTime.parse(endTime),
                notes, ActivityStatus.IDEA, stamp, stamp, null);
    }

    private static ActivityPlace place(String name, String address, Double latitude, Double longitude, String mapsUri) {
        return new ActivityPlace("place-" + UUID.randomUUID(), name, address, latitude, longitude, null, null, null, null,
                null, null, null, null, null, mapsUri, null);
    }
}
