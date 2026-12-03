package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.application.TripExpensesUseCase;
import com.poente.api.trips.domain.ActivityType;
import com.poente.api.trips.domain.InvalidTripExpenseException;
import com.poente.api.trips.domain.TripExpense;
import com.poente.api.trips.infrastructure.web.ActivityRequest.CostRequest;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Schema(description = "General trip expense fields for creation or full replacement")
public record TripExpenseRequest(
        @Schema(example = "Combustível e pedágios", description = "Expense title (1-200 characters after trimming)")
                @NotBlank(message = "title is required")
                @Size(max = TripExpense.TITLE_MAX_LENGTH, message = "title must not exceed 200 characters")
                String title,
        @Schema(
                        example = "transportation",
                        allowableValues = {"accommodation", "transportation", "food", "leisure", "other"},
                        description = "Expense category")
                @NotBlank(message = "category is required")
                String category,
        @NotNull(message = "cost is required") @Valid CostRequest cost,
        @Schema(example = "Estimativa de ida e volta", description = "Optional notes (up to 2000 characters)", nullable = true)
                @Size(max = TripExpense.NOTES_MAX_LENGTH, message = "notes must not exceed 2000 characters")
                String notes) {

    TripExpensesUseCase.Details toDetails() {
        ActivityType resolvedCategory;
        try {
            resolvedCategory = ActivityType.fromWire(category);
        } catch (RuntimeException invalid) {
            throw new InvalidTripExpenseException(
                    "category must be one of accommodation, transportation, food, leisure, other");
        }
        return new TripExpensesUseCase.Details(
                title, resolvedCategory, cost == null ? null : cost.toDomain(), notes);
    }
}
