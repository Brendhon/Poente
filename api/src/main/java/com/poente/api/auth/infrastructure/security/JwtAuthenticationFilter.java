package com.poente.api.auth.infrastructure.security;

import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
import com.poente.api.shared.security.AuthPrincipal;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import org.slf4j.MDC;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Authenticates Bearer session JWTs into SecurityContext without short-circuiting invalid tokens,
 * so ApiAuthEntryPoint emits one canonical 401 on protected routes.
 */
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";
    private static final String MDC_USER_ID = "userId";

    private final SessionTokenService sessionTokenService;
    private final AuthUserRepository users;

    public JwtAuthenticationFilter(SessionTokenService sessionTokenService, AuthUserRepository users) {
        this.sessionTokenService = sessionTokenService;
        this.users = users;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        boolean mdcSet = false;
        try {
            String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
            if (authHeader != null && authHeader.regionMatches(true, 0, BEARER_PREFIX, 0, BEARER_PREFIX.length())) {
                String token = authHeader.substring(BEARER_PREFIX.length()).trim();
                Optional<AuthPrincipal> principalOpt =
                        sessionTokenService.verify(token).filter(principal -> users.existsById(principal.userId()));
                if (principalOpt.isPresent()) {
                    AuthPrincipal principal = principalOpt.get();
                    UsernamePasswordAuthenticationToken authentication =
                            new UsernamePasswordAuthenticationToken(principal, null, List.of());
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContext context = SecurityContextHolder.createEmptyContext();
                    context.setAuthentication(authentication);
                    SecurityContextHolder.setContext(context);
                    MDC.put(MDC_USER_ID, principal.userId().toString());
                    mdcSet = true;
                } else {
                    SecurityContextHolder.clearContext();
                }
            }
            filterChain.doFilter(request, response);
        } finally {
            if (mdcSet) {
                MDC.remove(MDC_USER_ID);
            }
        }
    }
}
