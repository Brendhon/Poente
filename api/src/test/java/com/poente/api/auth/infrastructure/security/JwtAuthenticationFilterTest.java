package com.poente.api.auth.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.IssuedSessionToken;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
import com.poente.api.shared.security.AuthPrincipal;
import jakarta.servlet.ServletException;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

class JwtAuthenticationFilterTest {

    @AfterEach
    void cleanup() {
        SecurityContextHolder.clearContext();
        MDC.clear();
    }

    @Test
    void setsPrincipalAndMdcDuringRequestAndClearsMdcAfterCompletion() throws Exception {
        UUID userId = UUID.randomUUID();
        AuthPrincipal principal = new AuthPrincipal(userId, "ana@example.com", "Ana");
        AuthUserRepository users = mock(AuthUserRepository.class);
        when(users.existsById(userId)).thenReturn(true);
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(stubTokenService("valid-jwt", principal), users);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/auth/me");
        request.addHeader(HttpHeaders.AUTHORIZATION, "bearer valid-jwt");
        MockHttpServletResponse response = new MockHttpServletResponse();

        AtomicReference<String> mdcInsideChain = new AtomicReference<>();
        AtomicReference<Object> principalInsideChain = new AtomicReference<>();

        filter.doFilter(request, response, (req, res) -> {
            mdcInsideChain.set(MDC.get("userId"));
            principalInsideChain.set(
                    SecurityContextHolder.getContext().getAuthentication().getPrincipal());
        });

        assertThat(mdcInsideChain.get()).isEqualTo(userId.toString());
        assertThat(principalInsideChain.get()).isEqualTo(principal);
        assertThat(MDC.get("userId")).isNull();
    }

    @Test
    void clearsMdcEvenWhenDownstreamThrowsException() {
        UUID userId = UUID.randomUUID();
        AuthPrincipal principal = new AuthPrincipal(userId, "ana@example.com", "Ana");
        AuthUserRepository users = mock(AuthUserRepository.class);
        when(users.existsById(userId)).thenReturn(true);
        JwtAuthenticationFilter filter = new JwtAuthenticationFilter(stubTokenService("valid-jwt", principal), users);

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/auth/me");
        request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer valid-jwt");
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertThatThrownBy(() -> filter.doFilter(request, response, (req, res) -> {
                    assertThat(MDC.get("userId")).isEqualTo(userId.toString());
                    throw new ServletException("downstream failure");
                }))
                .isInstanceOf(ServletException.class);

        assertThat(MDC.get("userId")).isNull();
    }

    private static SessionTokenService stubTokenService(String expectedToken, AuthPrincipal principal) {
        return new SessionTokenService() {
            @Override
            public IssuedSessionToken issue(AuthUser user) {
                throw new UnsupportedOperationException();
            }

            @Override
            public Optional<AuthPrincipal> verify(String token) {
                return expectedToken.equals(token) ? Optional.of(principal) : Optional.empty();
            }
        };
    }
}
