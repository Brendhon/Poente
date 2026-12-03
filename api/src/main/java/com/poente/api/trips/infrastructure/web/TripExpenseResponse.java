package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.TripExpense;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.UUID;

@Schema(description = "General trip-level expense outside the timed itinerary")
public record TripExpenseResponse(
        @Schema(example = "550e8400-e29b-41d4-a716-446655440000") UUID id,
        @Schema(example = "550e8400-e29b-41d4-a716-446655440001") UUID tripId,
        @Schema(example = "Combustível e pedágios") String title,
        @Schema(
                        example = "transportation",
                        allowableValues = {"accommodation", "transportation", "food", "leisure", "other"})
                String category,
        @Schema(example = "640") String costAmount,
        @Schema(example = "Estimativa máxima ida e volta", nullable = true) String notes,
        Instant createdAt,
        Instant updatedAt) {

    static TripExpenseResponse from(TripExpense expense) {
        return new TripExpenseResponse(
                expense.id(),
                expense.tripId(),
                expense.title(),
                expense.category().wireValue(),
                expense.costAmount().stripTrailingZeros().toPlainString(),
                expense.notes(),
                expense.createdAt(),
                expense.updatedAt());
    }
}
