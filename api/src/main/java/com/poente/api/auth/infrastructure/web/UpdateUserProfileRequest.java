package com.poente.api.auth.infrastructure.web;

import com.poente.api.auth.application.UpdateUserProfileCommand;
import com.poente.api.auth.domain.MobilityAccessibility;
import com.poente.api.auth.domain.OnboardingAction;
import com.poente.api.auth.domain.TravelPace;
import com.poente.api.auth.domain.UserProfile;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "Request payload to create or update the authenticated user's profile")
public record UpdateUserProfileRequest(
        @Schema(example = "1992-06-15", description = "Optional user birth date (YYYY-MM-DD)", nullable = true)
                LocalDate birthDate,
        @Schema(
                        example = "none",
                        allowableValues = {"none", "limited_walking", "wheelchair", "stroller", "other"},
                        description = "Structured mobility or accessibility level",
                        nullable = true)
                String mobilityAccessibility,
        @Size(max = UserProfile.MAX_NOTE_LENGTH, message = "must not exceed 500 characters")
                @Schema(
                        example = "Prefers elevators when available",
                        description = "Optional accessibility or mobility note",
                        nullable = true)
                String mobilityAccessibilityNote,
        @Size(max = UserProfile.MAX_INTERESTS, message = "must not exceed 20 items")
                @Schema(
                        example = "[\"nature\", \"gastronomy\"]",
                        description = "Selected travel interest tags",
                        nullable = true)
                List<String> travelInterests,
        @Schema(
                        example = "balanced",
                        allowableValues = {"relaxed", "balanced", "intense"},
                        description = "Preferred daily travel pace",
                        nullable = true)
                String preferredPace,
        @Schema(
                        example = "complete",
                        allowableValues = {"complete", "skip"},
                        description = "Optional onboarding state transition",
                        nullable = true)
                String onboardingAction) {

    public UpdateUserProfileCommand toCommand() {
        MobilityAccessibility mobility = mobilityAccessibility == null || mobilityAccessibility.isBlank()
                ? MobilityAccessibility.NONE
                : MobilityAccessibility.fromCode(mobilityAccessibility);
        TravelPace pace = preferredPace == null || preferredPace.isBlank()
                ? null
                : TravelPace.fromCode(preferredPace);
        OnboardingAction action = onboardingAction == null || onboardingAction.isBlank()
                ? null
                : OnboardingAction.fromCode(onboardingAction);
        return new UpdateUserProfileCommand(
                birthDate,
                mobility,
                mobilityAccessibilityNote,
                travelInterests,
                pace,
                action);
    }
}
