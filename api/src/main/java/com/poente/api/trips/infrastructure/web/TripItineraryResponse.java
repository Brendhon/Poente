package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.ItineraryDay;
import com.poente.api.trips.domain.ScheduledActivity;
import com.poente.api.trips.domain.TripBudget;
import com.poente.api.trips.domain.TripItinerary;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Schema(description = "Day-grouped itinerary for a trip")
public record TripItineraryResponse(
        @Schema(example = "550e8400-e29b-41d4-a716-446655440001") UUID tripId,
        @Schema(example = "2027-03-10") LocalDate startDate,
        @Schema(example = "2027-03-12") LocalDate endDate,
        List<ItineraryDayResponse> days,
        TripBudget budget,
        List<TripExpenseResponse> expenses) {

    @Schema(description = "Single day in the trip itinerary")
    public record ItineraryDayResponse(
            @Schema(example = "1") int dayNumber,
            @Schema(example = "2027-03-10") LocalDate date,
            @Schema(example = "180") long dailyDurationMinutes,
            @Schema(example = "false") boolean hasTimeConflicts,
            List<ActivityResponse> banners,
            List<ActivityResponse> untimedItems,
            List<ScheduledActivityResponse> timedItems) {

        static ItineraryDayResponse from(ItineraryDay day) {
            return new ItineraryDayResponse(
                    day.dayNumber(),
                    day.date(),
                    day.dailyDurationMinutes(),
                    day.hasTimeConflicts(),
                    day.banners().stream().map(ActivityResponse::from).toList(),
                    day.untimedItems().stream().map(ActivityResponse::from).toList(),
                    day.timedItems().stream().map(ScheduledActivityResponse::from).toList());
        }
    }

    @Schema(description = "Timed activity entry with duration and conflict metadata")
    public record ScheduledActivityResponse(
            ActivityResponse activity,
            @Schema(example = "150") long durationMinutes,
            @Schema(example = "false") boolean hasTimeConflict,
            List<UUID> conflictingActivityIds) {

        static ScheduledActivityResponse from(ScheduledActivity scheduled) {
            return new ScheduledActivityResponse(
                    ActivityResponse.from(scheduled.activity()),
                    scheduled.durationMinutes(),
                    scheduled.hasTimeConflict(),
                    scheduled.conflictingActivityIds());
        }
    }

    static TripItineraryResponse from(TripItinerary itinerary) {
        return new TripItineraryResponse(
                itinerary.tripId(),
                itinerary.startDate(),
                itinerary.endDate(),
                itinerary.days().stream().map(ItineraryDayResponse::from).toList(),
                itinerary.budget(),
                itinerary.expenses().stream().map(TripExpenseResponse::from).toList());
    }
}
