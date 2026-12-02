package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.BudgetTier;
import com.poente.api.trips.domain.GroupComposition;
import com.poente.api.trips.domain.TripPace;
import com.poente.api.trips.domain.TripProfile;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;

@Schema(description = "Optional trip planning profile (party size, composition, budget tier, pace, interests, constraints)")
public record TripProfileRequest(
        @Schema(example = "2", description = "Number of travelers without a name (1-99)", nullable = true)
                @Min(value = TripProfile.TRAVELER_COUNT_MIN, message = "travelerCount must be between 1 and 99")
                @Max(value = TripProfile.TRAVELER_COUNT_MAX, message = "travelerCount must be between 1 and 99")
                Integer travelerCount,
        @Schema(
                        example = "couple",
                        allowableValues = {"solo", "couple", "family_with_kids", "friends", "group"},
                        description = "Optional composition of the travel group",
                        nullable = true)
                String groupComposition,
        @Schema(
                        example = "moderate",
                        allowableValues = {"budget", "moderate", "comfort", "luxury"},
                        description = "Optional target budget tier for the trip",
                        nullable = true)
                String budgetTier,
        @Schema(
                        example = "balanced",
                        allowableValues = {"relaxed", "balanced", "intense"},
                        description = "Optional trip-specific daily pace override",
                        nullable = true)
                String pace,
        @Schema(
                        example = "[\"gastronomy\", \"culture\"]",
                        description = "Optional trip-specific interest tags (at most 20 items, each up to 50 characters)",
                        nullable = true)
                @Size(max = TripProfile.MAX_INTERESTS, message = "tripInterests must contain at most 20 items")
                List<
                                @Size(
                                        max = TripProfile.MAX_INTEREST_LENGTH,
                                        message = "each trip interest must not exceed 50 characters")
                                String>
                        tripInterests,
        @Schema(
                        example = "Evitar escadarias longas",
                        description = "Optional group accessibility, dietary, or scheduling constraints (up to 500 characters)",
                        nullable = true)
                @Size(
                        max = TripProfile.MAX_CONSTRAINTS_LENGTH,
                        message = "groupConstraints must not exceed 500 characters")
                String groupConstraints,
        @Schema(description = "Explicit unnamed count; zero clears it", nullable = true)
                @Min(0)
                @Max(TripProfile.TRAVELER_COUNT_MAX)
                Integer manualTravelerCount) {

    TripProfile toDomain() {
        GroupComposition composition = groupComposition == null || groupComposition.isBlank()
                ? null
                : GroupComposition.fromCode(groupComposition);
        BudgetTier budget = budgetTier == null || budgetTier.isBlank() ? null : BudgetTier.fromCode(budgetTier);
        TripPace parsedPace = pace == null || pace.isBlank() ? null : TripPace.fromCode(pace);
        Integer count = travelerCount;
        if (manualTravelerCount != null) count = manualTravelerCount == 0 ? null : manualTravelerCount;
        return new TripProfile(
                count, composition, budget, parsedPace, tripInterests, groupConstraints);
    }
}
