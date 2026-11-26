package com.poente.api.auth.infrastructure.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Schema(description = "Google Sign-In request carrying a Google Identity ID token")
public record GoogleSignInRequest(
        @Schema(description = "Google Identity ID token obtained from Google Sign-In")
                @NotBlank(message = "idToken is required")
                @Size(max = 4096, message = "idToken must not exceed 4096 characters")
                String idToken) {}
