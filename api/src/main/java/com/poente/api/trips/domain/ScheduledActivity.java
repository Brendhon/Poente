package com.poente.api.trips.domain;

import java.util.List;
import java.util.UUID;

/** Activity entry inside a day's timed schedule with computed duration and conflict flags. */
public record ScheduledActivity(
        Activity activity,
        long durationMinutes,
        boolean hasTimeConflict,
        List<UUID> conflictingActivityIds) {}
