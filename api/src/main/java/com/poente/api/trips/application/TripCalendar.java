package com.poente.api.trips.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Resolves the reference date for derived trip status: the client's local date when supplied,
 * otherwise the current date in {@code app.time-zone}.
 */
@Component
public class TripCalendar {

    private final Clock clock;
    private final ZoneId fallbackZone;

    public TripCalendar(Clock clock, @Value("${app.time-zone}") String fallbackZone) {
        this.clock = clock;
        this.fallbackZone = ZoneId.of(fallbackZone);
    }

    public LocalDate resolve(LocalDate clientToday) {
        return clientToday != null ? clientToday : LocalDate.now(clock.withZone(fallbackZone));
    }
}
