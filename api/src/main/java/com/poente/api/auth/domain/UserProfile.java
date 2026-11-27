package com.poente.api.auth.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/** User-owned personalization preferences and first-access onboarding state. */
public record UserProfile(
        UUID userId,
        LocalDate birthDate,
        MobilityAccessibility mobilityAccessibility,
        String mobilityAccessibilityNote,
        List<String> travelInterests,
        TravelPace preferredPace,
        Instant onboardingCompletedAt,
        Instant onboardingSkippedAt,
        Instant createdAt,
        Instant updatedAt) {

    public static final LocalDate MIN_BIRTH_DATE = LocalDate.of(1900, 1, 1);
    public static final int MAX_NOTE_LENGTH = 500;
    public static final int MAX_INTERESTS = 20;
    public static final int MAX_INTEREST_LENGTH = 50;

    public UserProfile {
        Objects.requireNonNull(userId, "userId must not be null");
        mobilityAccessibility = mobilityAccessibility == null ? MobilityAccessibility.NONE : mobilityAccessibility;
        travelInterests = normalizeInterests(travelInterests);
    }

    public static UserProfile empty(UUID userId) {
        return new UserProfile(
                userId,
                null,
                MobilityAccessibility.NONE,
                null,
                List.of(),
                null,
                null,
                null,
                null,
                null);
    }

    public static void validateBirthDate(LocalDate birthDate, LocalDate today) {
        if (birthDate == null) {
            return;
        }
        if (birthDate.isBefore(MIN_BIRTH_DATE)) {
            throw new UserProfileValidationException("birthDate must not be before " + MIN_BIRTH_DATE);
        }
        if (birthDate.isAfter(today)) {
            throw new UserProfileValidationException("birthDate must not be in the future");
        }
    }

    public static String normalizeNote(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_NOTE_LENGTH) {
            throw new UserProfileValidationException(
                    "mobilityAccessibilityNote must not exceed " + MAX_NOTE_LENGTH + " characters");
        }
        return trimmed;
    }

    public static List<String> normalizeInterests(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        Set<String> deduplicated = new LinkedHashSet<>();
        for (String item : raw) {
            if (item == null) {
                continue;
            }
            String normalized = item.trim().toLowerCase(Locale.ROOT);
            if (normalized.isEmpty()) {
                continue;
            }
            if (normalized.length() > MAX_INTEREST_LENGTH) {
                throw new UserProfileValidationException(
                        "Each travel interest must not exceed " + MAX_INTEREST_LENGTH + " characters");
            }
            deduplicated.add(normalized);
            if (deduplicated.size() > MAX_INTERESTS) {
                throw new UserProfileValidationException(
                        "travelInterests must not exceed " + MAX_INTERESTS + " items");
            }
        }
        return List.copyOf(new ArrayList<>(deduplicated));
    }
}
