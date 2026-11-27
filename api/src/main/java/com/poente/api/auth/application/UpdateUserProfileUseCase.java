package com.poente.api.auth.application;

import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.auth.domain.MobilityAccessibility;
import com.poente.api.auth.domain.OnboardingAction;
import com.poente.api.auth.domain.UserProfile;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.UserProfileRepository;
import com.poente.api.shared.security.AuthPrincipal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Upserts the authenticated user's profile and manages onboarding completion/skip timestamps. */
@Service
public class UpdateUserProfileUseCase {

    private final AuthUserRepository authUserRepository;
    private final UserProfileRepository userProfileRepository;
    private final Clock clock;

    public UpdateUserProfileUseCase(
            AuthUserRepository authUserRepository,
            UserProfileRepository userProfileRepository,
            Clock clock) {
        this.authUserRepository = authUserRepository;
        this.userProfileRepository = userProfileRepository;
        this.clock = clock;
    }

    @Transactional
    public UserProfile execute(AuthPrincipal principal, UpdateUserProfileCommand command) {
        authUserRepository
                .findById(principal.userId())
                .orElseThrow(() -> new AuthUserNotFoundException(principal.userId()));

        Instant now = Instant.now(clock);
        LocalDate today = LocalDate.now(clock);

        UserProfile.validateBirthDate(command.birthDate(), today);
        MobilityAccessibility mobility = command.mobilityAccessibility() == null
                ? MobilityAccessibility.NONE
                : command.mobilityAccessibility();
        String note = UserProfile.normalizeNote(command.mobilityAccessibilityNote());
        List<String> interests = UserProfile.normalizeInterests(command.travelInterests());

        Optional<UserProfile> existingOpt = userProfileRepository.findByUserId(principal.userId());
        Instant createdAt = existingOpt.map(UserProfile::createdAt).orElse(now);
        Instant existingCompleted = existingOpt.map(UserProfile::onboardingCompletedAt).orElse(null);
        Instant existingSkipped = existingOpt.map(UserProfile::onboardingSkippedAt).orElse(null);

        Instant completedAt;
        Instant skippedAt;
        if (command.onboardingAction() == OnboardingAction.SKIP) {
            completedAt = existingCompleted;
            skippedAt = existingCompleted == null
                    ? (existingSkipped != null ? existingSkipped : now)
                    : null;
        } else {
            // Both explicit "complete" and saving from Profile Settings mark onboarding completed.
            completedAt = existingCompleted != null ? existingCompleted : now;
            skippedAt = null;
        }

        UserProfile updated = new UserProfile(
                principal.userId(),
                command.birthDate(),
                mobility,
                note,
                interests,
                command.preferredPace(),
                completedAt,
                skippedAt,
                createdAt,
                now);
        return userProfileRepository.save(updated);
    }
}
