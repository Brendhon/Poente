package com.poente.api.auth.infrastructure.web;

import com.poente.api.auth.domain.UserProfile;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "Authenticated user travel preferences and onboarding status")
public record UserProfileResponse(
        @Schema(example = "1992-06-15", description = "Optional user birth date", nullable = true)
                LocalDate birthDate,
        @Schema(
                        example = "none",
                        allowableValues = {"none", "limited_walking", "wheelchair", "stroller", "other"},
                        description = "Structured mobility or accessibility level")
                String mobilityAccessibility,
        @Schema(
                        example = "Prefers step-free access at museums",
                        description = "Optional free-text accessibility note",
                        nullable = true)
                String mobilityAccessibilityNote,
        @Schema(example = "[\"culture\", \"gastronomy\"]", description = "Normalized travel interest tags")
                List<String> travelInterests,
        @Schema(
                        example = "balanced",
                        allowableValues = {"relaxed", "balanced", "intense"},
                        description = "Preferred daily travel pace",
                        nullable = true)
                String preferredPace,
        @Schema(
                        example = "2026-11-27T18:00:00Z",
                        description = "Timestamp when onboarding was completed",
                        nullable = true)
                Instant onboardingCompletedAt,
        @Schema(
                        example = "2026-11-27T18:00:00Z",
                        description = "Timestamp when onboarding was skipped",
                        nullable = true)
                Instant onboardingSkippedAt) {

    public static UserProfileResponse from(UserProfile profile) {
        return new UserProfileResponse(
                profile.birthDate(),
                profile.mobilityAccessibility().code(),
                profile.mobilityAccessibilityNote(),
                profile.travelInterests(),
                profile.preferredPace() != null ? profile.preferredPace().code() : null,
                profile.onboardingCompletedAt(),
                profile.onboardingSkippedAt());
    }
}
