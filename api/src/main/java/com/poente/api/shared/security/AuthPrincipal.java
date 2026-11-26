package com.poente.api.shared.security;

import java.util.UUID;

/** Authenticated user identity derived from a validated session JWT. */
public record AuthPrincipal(UUID userId, String email, String name) {}
