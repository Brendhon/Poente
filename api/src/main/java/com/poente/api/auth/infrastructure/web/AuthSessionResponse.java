package com.poente.api.auth.infrastructure.web;

import com.poente.api.auth.application.AuthSessionResult;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

@Schema(description = "Issued Poente session token and authenticated user profile")
public record AuthSessionResponse(
        @Schema(description = "Signed Poente session JWT") String accessToken,
        @Schema(example = "Bearer", description = "Authorization token scheme") String tokenType,
        @Schema(example = "2026-12-03T10:15:00Z", description = "UTC expiration timestamp of the session token")
                Instant expiresAt,
        @Schema(description = "Authenticated user profile") AuthUserResponse user) {

    public static AuthSessionResponse from(AuthSessionResult result) {
        return new AuthSessionResponse(
                result.token().accessToken(),
                "Bearer",
                result.token().expiresAt(),
                AuthUserResponse.from(result.user()));
    }
}
