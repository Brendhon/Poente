package com.poente.api.auth.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.poente.api.auth.domain.AuthUser;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.UUID;

@Schema(description = "Authenticated user profile summary")
public record AuthUserResponse(
        @Schema(example = "550e8400-e29b-41d4-a716-446655440000", description = "Unique user identifier")
                UUID id,
        @Schema(example = "traveler@example.com", description = "Verified user email address") String email,
        @Schema(example = "Ana Silva", description = "User display name") String name,
        @Schema(
                        example = "https://lh3.googleusercontent.com/a/example",
                        description = "Optional profile picture URL",
                        nullable = true)
                String pictureUrl,
        @JsonInclude(JsonInclude.Include.ALWAYS)
                @Schema(
                        example = "pt-BR",
                        description = "Preferred interface language (pt-BR or en), null when not explicitly set",
                        allowableValues = {"pt-BR", "en"},
                        nullable = true)
                String preferredLocale) {

    public static AuthUserResponse from(AuthUser user) {
        return new AuthUserResponse(
                user.id(),
                user.email(),
                user.name(),
                user.pictureUrl(),
                user.preferredLocale() != null ? user.preferredLocale().code() : null);
    }
}
