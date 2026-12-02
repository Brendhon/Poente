package com.poente.api.trips.application;

import com.poente.api.trips.domain.ActivityPlace;
import com.poente.api.trips.domain.ActivityStatus;
import com.poente.api.trips.domain.ActivityType;
import java.time.LocalDate;
import java.time.LocalTime;

/** Command payload for creating or replacing a trip activity. */
public record ActivityDetails(
        ActivityType type,
        String subType,
        String title,
        ActivityPlace place,
        LocalDate startDate,
        LocalDate endDate,
        LocalTime startTime,
        LocalTime endTime,
        String notes,
        ActivityStatus status) {}
