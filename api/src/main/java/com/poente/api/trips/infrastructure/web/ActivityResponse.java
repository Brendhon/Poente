package com.poente.api.trips.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.poente.api.trips.domain.Activity;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

@Schema(description = "Activity belonging to a trip owned by the authenticated user")
public record ActivityResponse(
        @Schema(example = "550e8400-e29b-41d4-a716-446655440000") UUID id,
        @Schema(example = "550e8400-e29b-41d4-a716-446655440001") UUID tripId,
        @Schema(
                        example = "leisure",
                        allowableValues = {"accommodation", "transportation", "food", "leisure", "other"})
                String type,
        @Schema(example = "museum", nullable = true) String subType,
        @Schema(example = "Museu Nacional do Prado") String title,
        @Schema(nullable = true) ActivityPlaceResponse place,
        @Schema(example = "2027-03-11") LocalDate startDate,
        @Schema(example = "2027-03-11") LocalDate endDate,
        @Schema(type = "string", example = "10:00", nullable = true)
                @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "HH:mm")
                LocalTime startTime,
        @Schema(type = "string", example = "12:30", nullable = true)
                @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "HH:mm")
                LocalTime endTime,
        @Schema(example = "Comprar ingressos com antecedência", nullable = true) String notes,
        @Schema(allowableValues = {"idea", "quoted", "chosen", "booked"}) String status,
        Instant createdAt,
        Instant updatedAt,
        @Schema(example = "125.50", nullable = true) String costAmount,
        @Schema(description = "Whether the activity is eligible for automatic Google Places lookup")
                boolean canEnrichPlace) {

    static ActivityResponse from(Activity activity) {
        return new ActivityResponse(
                activity.id(),
                activity.tripId(),
                activity.type().wireValue(),
                activity.subType(),
                activity.title(),
                ActivityPlaceResponse.from(activity.place()),
                activity.startDate(),
                activity.endDate(),
                activity.startTime(),
                activity.endTime(),
                activity.notes(),
                activity.status().wireValue(),
                activity.createdAt(),
                activity.updatedAt(),
                activity.costAmount() == null ? null : activity.costAmount().stripTrailingZeros().toPlainString(),
                activity.canEnrichPlace());
    }
}
