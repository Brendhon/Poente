package com.poente.api.shared.web;

import java.util.List;

/** Single source of truth for unauthenticated routes shared by SecurityConfig and OpenAPI. */
public final class PublicPaths {

    public static final List<String> PATTERNS = List.of(
            "/actuator/health",
            "/actuator/info",
            "/actuator/prometheus",
            "/swagger-ui.html",
            "/swagger-ui/**",
            "/v3/api-docs",
            "/v3/api-docs/**",
            "/auth/google");

    private PublicPaths() {}

    public static String[] asArray() {
        return PATTERNS.toArray(String[]::new);
    }
}
