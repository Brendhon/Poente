package com.poente.api.auth.infrastructure.web;

import com.poente.api.auth.application.GetUserProfileUseCase;
import com.poente.api.auth.application.UpdateUserProfileUseCase;
import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.auth.domain.UserProfile;
import com.poente.api.shared.security.AuthPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/profile")
@Tag(name = "User Profile", description = "Authenticated user travel preferences and onboarding state")
public class UserProfileController {

    private final GetUserProfileUseCase getUserProfileUseCase;
    private final UpdateUserProfileUseCase updateUserProfileUseCase;

    public UserProfileController(
            GetUserProfileUseCase getUserProfileUseCase,
            UpdateUserProfileUseCase updateUserProfileUseCase) {
        this.getUserProfileUseCase = getUserProfileUseCase;
        this.updateUserProfileUseCase = updateUserProfileUseCase;
    }

    @GetMapping
    @Operation(summary = "Return the travel preferences profile of the currently authenticated user")
    public UserProfileResponse getProfile(@AuthenticationPrincipal AuthPrincipal principal) {
        if (principal == null) {
            throw new AuthUserNotFoundException(null);
        }
        UserProfile profile = getUserProfileUseCase.execute(principal);
        return UserProfileResponse.from(profile);
    }

    @PutMapping
    @Operation(summary = "Create or update the travel preferences profile of the currently authenticated user")
    public UserProfileResponse updateProfile(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody UpdateUserProfileRequest request) {
        if (principal == null) {
            throw new AuthUserNotFoundException(null);
        }
        UserProfile updated = updateUserProfileUseCase.execute(principal, request.toCommand());
        return UserProfileResponse.from(updated);
    }
}
