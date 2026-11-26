package com.poente.api.auth.infrastructure.web;

import com.poente.api.auth.application.AuthSessionResult;
import com.poente.api.auth.application.GetCurrentUserUseCase;
import com.poente.api.auth.application.SignInWithGoogleUseCase;
import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.shared.security.AuthPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
@Tag(name = "Authentication", description = "Google Sign-In and authenticated session profile")
public class AuthController {

    private final SignInWithGoogleUseCase signInWithGoogleUseCase;
    private final GetCurrentUserUseCase getCurrentUserUseCase;

    public AuthController(
            SignInWithGoogleUseCase signInWithGoogleUseCase,
            GetCurrentUserUseCase getCurrentUserUseCase) {
        this.signInWithGoogleUseCase = signInWithGoogleUseCase;
        this.getCurrentUserUseCase = getCurrentUserUseCase;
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
}
