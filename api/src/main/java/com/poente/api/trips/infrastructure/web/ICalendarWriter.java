package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.application.TripCalendarSubscriptionUseCase.Feed;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityPlace;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.Locale;
import java.util.regex.Pattern;

final class ICalendarWriter {
    private static final DateTimeFormatter DATE = DateTimeFormatter.BASIC_ISO_DATE;
    private static final DateTimeFormatter UTC = DateTimeFormatter.ofPattern("uuuuMMdd'T'HHmmss'Z'", Locale.ROOT)
            .withZone(ZoneOffset.UTC);
    private static final Pattern INVALID_TEXT = Pattern.compile("[\\p{Cntrl}&&[^\\r\\n\\t]]");
    private static final Comparator<Activity> EVENT_ORDER = Comparator.comparing(Activity::startDate)
            .thenComparing(Activity::startTime, Comparator.nullsFirst(Comparator.naturalOrder()))
            .thenComparing(Activity::id);

    private ICalendarWriter() {}

    static byte[] write(Feed feed) {
        var calendar = new StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Poente//Trip Calendar//EN\r\n");
        appendText(calendar, "X-WR-CALNAME:", feed.tripName());
        if (feed.activities().isEmpty()) {
            // RFC 5545 requires at least one component, even when the itinerary has no events.
            calendar.append("BEGIN:VTIMEZONE\r\nTZID:Etc/UTC\r\nBEGIN:STANDARD\r\n")
                    .append("DTSTART:19700101T000000\r\nTZOFFSETFROM:+0000\r\nTZOFFSETTO:+0000\r\n")
                    .append("END:STANDARD\r\nEND:VTIMEZONE\r\n");
        }
        feed.activities().stream().sorted(EVENT_ORDER)
                .forEach(activity -> appendEvent(calendar, activity, feed.timeZone(), feed.timeZoneChangedAt()));
        return calendar.append("END:VCALENDAR\r\n").toString().getBytes(StandardCharsets.UTF_8);
    }

    private static void appendEvent(StringBuilder calendar, Activity activity, ZoneId zone, Instant timeZoneChangedAt) {
        Instant revisedAt = activity.updatedAt();
        if (activity.startTime() != null && timeZoneChangedAt.isAfter(revisedAt)) {
            revisedAt = timeZoneChangedAt;
        }
        calendar.append("BEGIN:VEVENT\r\n")
                .append("UID:").append(activity.id()).append("@poente\r\n")
                .append("DTSTAMP:").append(UTC.format(revisedAt)).append("\r\n");
        if (activity.startTime() == null) {
            calendar.append("DTSTART;VALUE=DATE:").append(DATE.format(activity.startDate())).append("\r\n")
                    .append("DTEND;VALUE=DATE:").append(DATE.format(activity.endDate().plusDays(1))).append("\r\n");
        } else {
            LocalDateTime localStart = activity.startDate().atTime(activity.startTime());
            var start = localStart.atZone(zone).toInstant();
            var end = start.plus(Duration.ofHours(1));
            if (activity.endTime() != null || activity.endDate().isAfter(activity.startDate())) {
                LocalDateTime localEnd = activity.endTime() == null
                        ? activity.endDate().plusDays(1).atStartOfDay()
                        : activity.endDate().atTime(activity.endTime());
                end = localEnd.atZone(zone).toInstant();
                if (!end.isAfter(start)) {
                    // A gap can shift the start past the end. Preserve the planned wall-clock duration.
                    end = start.plus(Duration.between(localStart, localEnd));
                }
            }
            calendar.append("DTSTART:").append(UTC.format(start)).append("\r\n")
                    .append("DTEND:").append(UTC.format(end)).append("\r\n");
        }
        appendText(calendar, "SUMMARY:", activity.title());
        ActivityPlace place = activity.place();
        if (place != null) {
            String address = place.formattedAddress();
            appendText(calendar, "LOCATION:", address == null ? place.displayName()
                    // Address-type places repeat their name as the start of the formatted address.
                    : address.startsWith(place.displayName()) ? address : place.displayName() + ", " + address);
            if (place.latitude() != null) {
                // GEO is a pair of floats whose ';' separator must stay unescaped.
                calendar.append("GEO:").append(coordinate(place.latitude()))
                        .append(';').append(coordinate(place.longitude())).append("\r\n");
            }
        }
        String mapsUri = place == null ? null : place.googleMapsUri();
        String description = activity.notes() == null ? mapsUri
                : mapsUri == null ? activity.notes() : activity.notes() + "\n\n" + mapsUri;
        if (description != null) {
            appendText(calendar, "DESCRIPTION:", description);
        }
        calendar.append("END:VEVENT\r\n");
    }

    private static String coordinate(double value) {
        // Double.toString switches to scientific notation, which GEO floats do not allow.
        return BigDecimal.valueOf(value).stripTrailingZeros().toPlainString();
    }

    private static void appendText(StringBuilder calendar, String prefix, String value) {
        String escaped = INVALID_TEXT.matcher(value).replaceAll("")
                .replace("\\", "\\\\")
                .replace("\r\n", "\\n")
                .replace("\r", "\\n")
                .replace("\n", "\\n")
                .replace(";", "\\;")
                .replace(",", "\\,");
        calendar.append(prefix);
        int lineBytes = prefix.length();
        for (int offset = 0; offset < escaped.length();) {
            int codePoint = escaped.codePointAt(offset);
            int byteCount = codePoint <= 0x7F ? 1 : codePoint <= 0x7FF ? 2 : codePoint <= 0xFFFF ? 3 : 4;
            if (lineBytes + byteCount > 75) {
                calendar.append("\r\n ");
                lineBytes = 1;
            }
            calendar.appendCodePoint(codePoint);
            lineBytes += byteCount;
            offset += Character.charCount(codePoint);
        }
        calendar.append("\r\n");
    }
}
