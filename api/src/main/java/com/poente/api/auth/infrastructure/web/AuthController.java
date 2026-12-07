package com.poente.api.auth.infrastructure.web;

import com.poente.api.auth.application.AuthSessionResult;
import com.poente.api.auth.application.DeleteAccountUseCase;
import com.poente.api.auth.application.GetCurrentUserUseCase;
import com.poente.api.auth.application.SignInWithGoogleUseCase;
import com.poente.api.auth.application.UpdatePreferredLocaleUseCase;
import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.shared.security.AuthPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
@Tag(name = "Authentication", description = "Google Sign-In and authenticated session profile")
public class AuthController {

    private final SignInWithGoogleUseCase signInWithGoogleUseCase;
    private final GetCurrentUserUseCase getCurrentUserUseCase;
    private final UpdatePreferredLocaleUseCase updatePreferredLocaleUseCase;
    private final DeleteAccountUseCase deleteAccountUseCase;

    public AuthController(
            SignInWithGoogleUseCase signInWithGoogleUseCase,
            GetCurrentUserUseCase getCurrentUserUseCase,
            UpdatePreferredLocaleUseCase updatePreferredLocaleUseCase,
            DeleteAccountUseCase deleteAccountUseCase) {
        this.signInWithGoogleUseCase = signInWithGoogleUseCase;
        this.getCurrentUserUseCase = getCurrentUserUseCase;
        this.updatePreferredLocaleUseCase = updatePreferredLocaleUseCase;
        this.deleteAccountUseCase = deleteAccountUseCase;
    }

    @PostMapping("/google")
    @Operation(summary = "Authenticate with a Google ID token and issue a Poente session JWT")
    public AuthSessionResponse signInWithGoogle(@Valid @RequestBody GoogleSignInRequest request) {
        AuthSessionResult result = signInWithGoogleUseCase.execute(request.idToken());
        return AuthSessionResponse.from(result);
    }

    @GetMapping("/me")
    @Operation(summary = "Return the profile of the currently authenticated user")
    public AuthUserResponse getCurrentUser(@AuthenticationPrincipal AuthPrincipal principal) {
        if (principal == null) {
            throw new AuthUserNotFoundException(null);
        }
        AuthUser user = getCurrentUserUseCase.execute(principal);
        return AuthUserResponse.from(user);
    }

    @PutMapping("/me/locale")
    @Operation(summary = "Update the preferred language of the currently authenticated user")
    public AuthUserResponse updatePreferredLocale(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Valid @RequestBody UpdatePreferredLocaleRequest request) {
        if (principal == null) {
            throw new AuthUserNotFoundException(null);
        }
        AuthUser updated = updatePreferredLocaleUseCase.execute(principal, request.preferredLocale());
        return AuthUserResponse.from(updated);
    }

    @PostMapping("/me/deletion/challenge")
    @Operation(summary = "Issue a short-lived Google nonce for deleting the current account")
    public ResponseEntity<AccountDeletionChallengeResponse> createDeletionChallenge(
            @AuthenticationPrincipal AuthPrincipal principal) {
        String nonce = deleteAccountUseCase.createChallenge(principal);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new AccountDeletionChallengeResponse(nonce));
    }

    @PostMapping("/me/deletion")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Permanently delete the current account after Google reauthentication and confirmation")
    public void deleteAccount(
            @AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody AccountDeletionRequest request) {
        deleteAccountUseCase.execute(principal, request.idToken());
    }

    public record AccountDeletionChallengeResponse(String nonce) {}
}
