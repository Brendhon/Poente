package com.poente.api.auth.infrastructure.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

@Schema(description = "Request payload to update the authenticated user's preferred language")
public record UpdatePreferredLocaleRequest(
        @NotBlank(message = "must not be blank")
                @Schema(
                        example = "en",
                        description = "Preferred interface language",
                        allowableValues = {"pt-BR", "en"})
                String preferredLocale) {}
