package com.poente.api.auth.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.IssuedSessionToken;
import com.poente.api.shared.security.AuthPrincipal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

class HmacSessionTokenServiceTest {

    private static final String SECRET = "test-session-jwt-secret-with-at-least-32-bytes";
    private static final String OTHER_SECRET = "other-session-jwt-secret-with-at-least-32-bytes";
    private static final Instant FIXED_NOW = Instant.parse("2026-11-26T12:00:00Z");

    @Test
    void issuesAndVerifiesSevenDaySessionToken() {
        Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        HmacSessionTokenService service = new HmacSessionTokenService(SECRET, Duration.ofDays(7), clock);
        AuthUser user = sampleUser(FIXED_NOW);

        IssuedSessionToken issued = service.issue(user);

        assertThat(issued.accessToken()).isNotBlank();
        assertThat(issued.expiresAt()).isEqualTo(FIXED_NOW.plus(Duration.ofDays(7)));

        Optional<AuthPrincipal> principal = service.verify(issued.accessToken());
        assertThat(principal).contains(new AuthPrincipal(user.id(), user.email(), user.name()));
    }

    @Test
    void rejectsExpiredToken() {
        Clock issueClock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        HmacSessionTokenService issuer = new HmacSessionTokenService(SECRET, Duration.ofDays(7), issueClock);
        IssuedSessionToken issued = issuer.issue(sampleUser(FIXED_NOW));

        Clock afterExpiry = Clock.fixed(FIXED_NOW.plus(Duration.ofDays(7)).plusSeconds(61), ZoneOffset.UTC);
        HmacSessionTokenService verifier = new HmacSessionTokenService(SECRET, Duration.ofDays(7), afterExpiry);

        assertThat(verifier.verify(issued.accessToken())).isEmpty();
    }

    @Test
    void rejectsTokenSignedWithDifferentSecret() {
        Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        HmacSessionTokenService issuer = new HmacSessionTokenService(OTHER_SECRET, Duration.ofDays(7), clock);
        HmacSessionTokenService verifier = new HmacSessionTokenService(SECRET, Duration.ofDays(7), clock);

        IssuedSessionToken issued = issuer.issue(sampleUser(FIXED_NOW));

        assertThat(verifier.verify(issued.accessToken())).isEmpty();
    }

    @Test
    void rejectsMalformedBlankAndUnexpectedIssuerTokens() {
        Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        HmacSessionTokenService service = new HmacSessionTokenService(SECRET, Duration.ofDays(7), clock);

        assertThat(service.verify(null)).isEmpty();
        assertThat(service.verify("")).isEmpty();
        assertThat(service.verify("   ")).isEmpty();
        assertThat(service.verify("not-a-jwt")).isEmpty();

        SecretKeySpec key = new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        NimbusJwtEncoder rawEncoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        String wrongIssuerToken = rawEncoder
                .encode(JwtEncoderParameters.from(
                        JwsHeader.with(MacAlgorithm.HS256).build(),
                        JwtClaimsSet.builder()
                                .issuer("other-app")
                                .subject(UUID.randomUUID().toString())
                                .issuedAt(FIXED_NOW)
                                .expiresAt(FIXED_NOW.plusSeconds(3600))
                                .claim("email", "user@example.com")
                                .claim("name", "User")
                                .build()))
                .getTokenValue();

        assertThat(service.verify(wrongIssuerToken)).isEmpty();
    }

    @Test
    void rejectsTokenWithoutExpirationOrWithInvalidClaims() {
        Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        HmacSessionTokenService service = new HmacSessionTokenService(SECRET, Duration.ofDays(7), clock);
        SecretKeySpec key = new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        NimbusJwtEncoder rawEncoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));

        String missingExpToken = rawEncoder
                .encode(JwtEncoderParameters.from(
                        JwsHeader.with(MacAlgorithm.HS256).build(),
                        JwtClaimsSet.builder()
                                .issuer(HmacSessionTokenService.ISSUER)
                                .subject(UUID.randomUUID().toString())
                                .issuedAt(FIXED_NOW)
                                .claim("email", "user@example.com")
                                .claim("name", "User")
                                .build()))
                .getTokenValue();
        assertThat(service.verify(missingExpToken)).isEmpty();

        String nonUuidSubToken = rawEncoder
                .encode(JwtEncoderParameters.from(
                        JwsHeader.with(MacAlgorithm.HS256).build(),
                        JwtClaimsSet.builder()
                                .issuer(HmacSessionTokenService.ISSUER)
                                .subject("not-a-uuid")
                                .issuedAt(FIXED_NOW)
                                .expiresAt(FIXED_NOW.plusSeconds(3600))
                                .claim("email", "user@example.com")
                                .claim("name", "User")
                                .build()))
                .getTokenValue();
        assertThat(service.verify(nonUuidSubToken)).isEmpty();

        String missingProfileClaimsToken = rawEncoder
                .encode(JwtEncoderParameters.from(
                        JwsHeader.with(MacAlgorithm.HS256).build(),
                        JwtClaimsSet.builder()
                                .issuer(HmacSessionTokenService.ISSUER)
                                .subject(UUID.randomUUID().toString())
                                .issuedAt(FIXED_NOW)
                                .expiresAt(FIXED_NOW.plusSeconds(3600))
                                .build()))
                .getTokenValue();
        assertThat(service.verify(missingProfileClaimsToken)).isEmpty();
    }

    @Test
    void failsFastWhenSecretOrTtlIsInvalid() {
        Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

        assertThatThrownBy(() -> new HmacSessionTokenService("short-secret", Duration.ofDays(7), clock))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("32 bytes");
        assertThatThrownBy(() -> new HmacSessionTokenService(" ".repeat(40), Duration.ofDays(7), clock))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("non-blank");
        assertThatThrownBy(() -> new HmacSessionTokenService(SECRET, Duration.ZERO, clock))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("positive");
        assertThatThrownBy(() -> new HmacSessionTokenService(SECRET, Duration.ofMinutes(-1), clock))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("positive");
    }

    private static AuthUser sampleUser(Instant now) {
        return new AuthUser(
                UUID.randomUUID(),
                "google-sub-" + UUID.randomUUID(),
                "ana@example.com",
                "Ana Silva",
                "https://example.com/avatar.png",
                null,
                now,
                now);
    }
}
