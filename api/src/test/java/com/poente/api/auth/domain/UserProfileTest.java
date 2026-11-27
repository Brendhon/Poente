package com.poente.api.auth.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class UserProfileTest {

    @Test
    void emptyCreatesCleanDefaultsForUser() {
        UUID userId = UUID.randomUUID();

        UserProfile profile = UserProfile.empty(userId);

        assertThat(profile.userId()).isEqualTo(userId);
        assertThat(profile.birthDate()).isNull();
        assertThat(profile.mobilityAccessibility()).isEqualTo(MobilityAccessibility.NONE);
        assertThat(profile.mobilityAccessibilityNote()).isNull();
        assertThat(profile.travelInterests()).isEmpty();
        assertThat(profile.preferredPace()).isNull();
        assertThat(profile.onboardingCompletedAt()).isNull();
        assertThat(profile.onboardingSkippedAt()).isNull();
    }

    @Test
    void validateBirthDateRejectsOutOfRangeDatesAndAcceptsValidDates() {
        LocalDate today = LocalDate.of(2026, 11, 27);

        UserProfile.validateBirthDate(null, today);
        UserProfile.validateBirthDate(LocalDate.of(1900, 1, 1), today);
        UserProfile.validateBirthDate(today, today);

        assertThatThrownBy(() -> UserProfile.validateBirthDate(LocalDate.of(1899, 12, 31), today))
                .isInstanceOf(UserProfileValidationException.class);
        assertThatThrownBy(() -> UserProfile.validateBirthDate(today.plusDays(1), today))
                .isInstanceOf(UserProfileValidationException.class);
    }

    @Test
    void normalizeNoteTrimsTurnsBlankToNullAndEnforcesMaxLength() {
        assertThat(UserProfile.normalizeNote(null)).isNull();
        assertThat(UserProfile.normalizeNote("   \t  ")).isNull();
        assertThat(UserProfile.normalizeNote("  Sem escadas  ")).isEqualTo("Sem escadas");

        String max = "a".repeat(UserProfile.MAX_NOTE_LENGTH);
        assertThat(UserProfile.normalizeNote(max)).hasSize(UserProfile.MAX_NOTE_LENGTH);

        String oversized = "a".repeat(UserProfile.MAX_NOTE_LENGTH + 1);
        assertThatThrownBy(() -> UserProfile.normalizeNote(oversized))
                .isInstanceOf(UserProfileValidationException.class);
    }

    @Test
    void normalizeInterestsTrimsLowercasesDeduplicatesAndEnforcesLimits() {
        List<String> normalized = UserProfile.normalizeInterests(
                Arrays.asList(" Nature ", "gastronomy", "NATURE", "", null, "  Culture  "));

        assertThat(normalized).containsExactly("nature", "gastronomy", "culture");

        List<String> tooMany = IntStream.range(0, UserProfile.MAX_INTERESTS + 1)
                .mapToObj(i -> "tag-" + i)
                .toList();
        assertThatThrownBy(() -> UserProfile.normalizeInterests(tooMany))
                .isInstanceOf(UserProfileValidationException.class);

        List<String> tooLong = List.of("x".repeat(UserProfile.MAX_INTEREST_LENGTH + 1));
        assertThatThrownBy(() -> UserProfile.normalizeInterests(tooLong))
                .isInstanceOf(UserProfileValidationException.class);
    }

    @Test
    void enumsParseCaseInsensitivelyAndRejectInvalidCodes() {
        assertThat(MobilityAccessibility.fromCode("WHEELCHAIR")).isEqualTo(MobilityAccessibility.WHEELCHAIR);
        assertThat(TravelPace.fromCode(" Balanced ")).isEqualTo(TravelPace.BALANCED);
        assertThat(OnboardingAction.fromCode("SKIP")).isEqualTo(OnboardingAction.SKIP);

        assertThatThrownBy(() -> MobilityAccessibility.fromCode("flying"))
                .isInstanceOf(UserProfileValidationException.class);
        assertThatThrownBy(() -> TravelPace.fromCode("turbo"))
                .isInstanceOf(UserProfileValidationException.class);
        assertThatThrownBy(() -> OnboardingAction.fromCode("cancel"))
                .isInstanceOf(UserProfileValidationException.class);
    }
}
