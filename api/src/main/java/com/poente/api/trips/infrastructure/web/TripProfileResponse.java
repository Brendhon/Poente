package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.TripProfile;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Optional planning profile attached to a trip")
public record TripProfileResponse(
        @Schema(example = "2", description = "Effective traveler count", nullable = true) Integer travelerCount,
        @Schema(example = "0", description = "Number of named travelers") int namedTravelerCount,
        @Schema(description = "Travelers whose names have not been entered", nullable = true) Integer manualTravelerCount,
        @Schema(
                        example = "couple",
                        allowableValues = {"solo", "couple", "family_with_kids", "friends", "group"},
                        nullable = true)
                String groupComposition,
        @Schema(
                        example = "moderate",
                        allowableValues = {"budget", "moderate", "comfort", "luxury"},
                        nullable = true)
                String budgetTier,
        @Schema(
                        example = "balanced",
                        allowableValues = {"relaxed", "balanced", "intense"},
                        nullable = true)
                String pace,
        @Schema(example = "[\"gastronomy\", \"culture\"]", description = "Trip-specific interest tags; empty when none")
                List<String> tripInterests,
        @Schema(example = "Evitar escadarias longas", nullable = true) String groupConstraints) {

    static TripProfileResponse from(TripProfile profile, int namedTravelerCount) {
        return new TripProfileResponse(
                profile.effectiveTravelerCount(namedTravelerCount),
                namedTravelerCount,
                profile.travelerCount(),
                profile.groupComposition() != null ? profile.groupComposition().code() : null,
                profile.budgetTier() != null ? profile.budgetTier().code() : null,
                profile.pace() != null ? profile.pace().code() : null,
                profile.tripInterests(),
                profile.groupConstraints());
    }
}
