package com.poente.api.shared.web;

import io.swagger.v3.oas.annotations.media.Schema;

/** Canonical error payload returned by all custom exception handlers and security entry points. */
@Schema(description = "Standard API error response")
public record ApiErrorResponse(
        @Schema(example = "Unauthorized", description = "Short HTTP status label") String error,
        @Schema(example = "UNAUTHORIZED", description = "Stable machine-readable error code") String code,
        @Schema(example = "Authentication required", description = "Developer-facing diagnostic message")
                String message) {}
