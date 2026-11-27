package com.poente.api.trips.domain;

import java.time.LocalDate;
import java.util.List;

/** Single day of a trip itinerary with multi-day banners, untimed items, and timed schedule. */
public record ItineraryDay(
        int dayNumber,
        LocalDate date,
        long dailyDurationMinutes,
        boolean hasTimeConflicts,
        List<Activity> banners,
        List<Activity> untimedItems,
        List<ScheduledActivity> timedItems) {}
