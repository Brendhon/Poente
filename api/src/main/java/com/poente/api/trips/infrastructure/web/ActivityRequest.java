package com.poente.api.trips.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.poente.api.trips.application.ActivityDetails;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityStatus;
import com.poente.api.trips.domain.ActivityType;
import com.poente.api.trips.domain.InvalidActivityException;
import com.poente.api.trips.domain.TripBudget.Cost;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalTime;
import tools.jackson.databind.JsonNode;

@Schema(description = "Activity fields for creation or full replacement")
public record ActivityRequest(
        @Schema(
                        example = "leisure",
                        allowableValues = {"accommodation", "transportation", "food", "leisure", "other"},
                        description = "Top-level activity category")
                @NotBlank(message = "type is required")
                String type,
        @Schema(example = "museum", description = "Optional Google Places subtype matching the category", nullable = true)
                @Size(max = 64, message = "subType must not exceed 64 characters")
                String subType,
        @Schema(example = "Museu Nacional do Prado", description = "Activity title (1-200 characters after trimming)")
                @NotBlank(message = "title is required")
                @Size(max = Activity.TITLE_MAX_LENGTH, message = "title must not exceed 200 characters")
                String title,
        @Schema(description = "Optional normalized place snapshot", nullable = true) @Valid ActivityPlaceRequest place,
        @Schema(example = "2027-03-11", description = "Start date within trip bounds (ISO local date)")
                @NotNull(message = "startDate is required")
                LocalDate startDate,
        @Schema(example = "2027-03-11", description = "End date within trip bounds (ISO local date, on or after startDate)")
                @NotNull(message = "endDate is required")
                LocalDate endDate,
        @Schema(type = "string", example = "10:00", description = "Optional start time (HH:mm)", nullable = true)
                LocalTime startTime,
        @Schema(type = "string", example = "12:30", description = "Optional end time (HH:mm)", nullable = true)
                LocalTime endTime,
        @Schema(example = "Comprar ingressos com antecedência", description = "Optional notes (up to 2000 characters)", nullable = true)
                @Size(max = Activity.NOTES_MAX_LENGTH, message = "notes must not exceed 2000 characters")
                String notes,
        @Schema(allowableValues = {"idea", "quoted", "chosen", "booked"}, nullable = true)
                String status,
        @Valid @Schema(description = "Optional cost change; omit to preserve an existing amount") CostRequest cost) {

    public record CostRequest(
            @JsonProperty(required = true) @Schema(type = "string", example = "125.50", nullable = true, description = "Null clears the cost") JsonNode amount,
            @NotBlank @Schema(example = "BRL") String currency) {
        Cost toDomain() {
            if (amount == null || amount.isNull()) return new Cost(null, currency);
            if (!amount.isString()) throw new InvalidActivityException("cost.amount must be a decimal string");
            return new Cost(amount.asString(), currency);
        }
    }

    ActivityDetails toDetails() {
        return new ActivityDetails(
                ActivityType.fromWire(type),
                subType,
                title,
                place == null ? null : place.toDomain(),
                startDate,
                endDate,
                startTime,
                endTime,
                notes,
                status == null ? null : ActivityStatus.fromWire(status),
                cost == null ? null : cost.toDomain());
    }
}
