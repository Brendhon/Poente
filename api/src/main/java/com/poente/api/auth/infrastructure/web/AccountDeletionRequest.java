package com.poente.api.auth.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonIgnore;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

public record AccountDeletionRequest(
        @Schema(description = "Fresh Google ID token carrying the account deletion nonce")
                @NotBlank
                @Size(max = 4096)
                String idToken,
        @Schema(
                        type = "boolean",
                        example = "true",
                        requiredMode = Schema.RequiredMode.REQUIRED,
                        description = "Explicit confirmation of permanent account deletion")
                JsonNode confirmed) {

    @JsonIgnore
    @AssertTrue(message = "confirmed must be true")
    public boolean isExplicitlyConfirmed() {
        return confirmed != null && confirmed.isBoolean() && confirmed.asBoolean();
    }
}
