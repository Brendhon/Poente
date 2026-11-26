package com.poente.api.auth.infrastructure.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.IssuedSessionToken;
import com.poente.api.auth.domain.port.SessionTokenService;
import com.poente.api.shared.security.AuthPrincipal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Component;

/** Issues and verifies HS256 Poente session JWTs signed with SESSION_JWT_SECRET. */
@Component
public class HmacSessionTokenService implements SessionTokenService {

    static final String ISSUER = "poente-api";
    private static final int MIN_SECRET_BYTES = 32;
    private static final Duration CLOCK_SKEW = Duration.ofSeconds(30);

    private final JwtEncoder jwtEncoder;
    private final JwtDecoder jwtDecoder;
    private final Duration tokenTtl;
    private final Clock clock;

    @Autowired
    public HmacSessionTokenService(
            @Value("${app.session.jwt-secret}") String jwtSecret,
            @Value("${app.session.jwt-ttl:P7D}") Duration tokenTtl,
            Clock clock) {
        if (jwtSecret == null
                || jwtSecret.isBlank()
                || jwtSecret.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES) {
            throw new IllegalArgumentException(
                    "app.session.jwt-secret must be non-blank and at least " + MIN_SECRET_BYTES + " bytes for HS256");
        }
        if (tokenTtl == null || tokenTtl.isZero() || tokenTtl.isNegative()) {
            throw new IllegalArgumentException("app.session.jwt-ttl must be positive");
        }

        SecretKey secretKey = new SecretKeySpec(jwtSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        this.jwtEncoder = new NimbusJwtEncoder(new ImmutableSecret<>(secretKey));

        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(secretKey)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        JwtTimestampValidator timestampValidator = new JwtTimestampValidator(CLOCK_SKEW);
        timestampValidator.setClock(clock);
        OAuth2TokenValidator<Jwt> expirationRequiredValidator = jwt -> jwt.getExpiresAt() != null
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "Session JWT must contain exp claim", null));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                expirationRequiredValidator, timestampValidator, new JwtIssuerValidator(ISSUER)));

        this.jwtDecoder = decoder;
        this.tokenTtl = tokenTtl;
        this.clock = clock;
    }

    @Override
    public IssuedSessionToken issue(AuthUser user) {
        Instant issuedAt = Instant.now(clock);
        Instant expiresAt = issuedAt.plus(tokenTtl);

        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).type("JWT").build();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .subject(user.id().toString())
                .issuedAt(issuedAt)
                .expiresAt(expiresAt)
                .id(UUID.randomUUID().toString())
                .claim("email", user.email())
                .claim("name", user.name())
                .build();

        String tokenValue = jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new IssuedSessionToken(tokenValue, expiresAt);
    }

    @Override
    public Optional<AuthPrincipal> verify(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Jwt jwt = jwtDecoder.decode(token);
            String subject = jwt.getSubject();
            String email = jwt.getClaimAsString("email");
            String name = jwt.getClaimAsString("name");
            if (subject == null || subject.isBlank() || email == null || email.isBlank() || name == null
                    || name.isBlank()) {
                return Optional.empty();
            }
            UUID userId = UUID.fromString(subject);
            return Optional.of(new AuthPrincipal(userId, email, name));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }
}
