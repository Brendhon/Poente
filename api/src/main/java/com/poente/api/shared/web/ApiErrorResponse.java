package com.poente.api.shared.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.Map;

/** Canonical error payload returned by all custom exception handlers and security entry points. */
@Schema(description = "Standard API error response")
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiErrorResponse(
        @Schema(example = "Unauthorized", description = "Short HTTP status label") String error,
        @Schema(example = "UNAUTHORIZED", description = "Stable machine-readable error code") String code,
        @Schema(example = "Authentication required", description = "Developer-facing diagnostic message")
                String message,
        @Schema(description = "Optional structured metadata for client branching", nullable = true)
                Map<String, Object> details) {

    public ApiErrorResponse(String error, String code, String message) {
        this(error, code, message, null);
    }
}
