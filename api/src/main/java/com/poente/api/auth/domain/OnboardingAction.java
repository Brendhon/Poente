package com.poente.api.auth.domain;

import java.util.Arrays;
import java.util.Locale;

/** Explicit onboarding transition requested when updating a user profile. */
public enum OnboardingAction {
    COMPLETE("complete"),
    SKIP("skip");

    private final String code;

    OnboardingAction(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static OnboardingAction fromCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new UserProfileValidationException("onboardingAction must not be blank");
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(value -> value.code.equals(normalized))
                .findFirst()
                .orElseThrow(() -> new UserProfileValidationException(
                        "Unsupported onboardingAction value: " + raw));
    }
}
