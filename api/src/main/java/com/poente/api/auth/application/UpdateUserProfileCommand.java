package com.poente.api.auth.application;

import com.poente.api.auth.domain.MobilityAccessibility;
import com.poente.api.auth.domain.OnboardingAction;
import com.poente.api.auth.domain.TravelPace;
import java.time.LocalDate;
import java.util.List;

/** Command carrying validated user profile preference inputs and optional onboarding transition. */
public record UpdateUserProfileCommand(
        LocalDate birthDate,
        MobilityAccessibility mobilityAccessibility,
        String mobilityAccessibilityNote,
        List<String> travelInterests,
        TravelPace preferredPace,
        OnboardingAction onboardingAction) {}
