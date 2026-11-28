package com.poente.api.auth.infrastructure.security;

import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.InvalidGoogleTokenException;
import com.poente.api.auth.domain.port.GoogleIdTokenVerifier;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;

/** Verifies Google Identity ID tokens against Google's JWKS and configured client ID. */
@Component
public class GoogleJwtIdTokenVerifier implements GoogleIdTokenVerifier {

    private static final Logger log = LoggerFactory.getLogger(GoogleJwtIdTokenVerifier.class);
    private static final Set<String> GOOGLE_ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");
    private static final Duration CLOCK_SKEW = Duration.ofSeconds(60);
    private static final int MAX_SUB_LENGTH = 255;
    private static final int MAX_EMAIL_LENGTH = 320;
    private static final int MAX_NAME_LENGTH = 255;
    private static final int MAX_PICTURE_URL_LENGTH = 2048;

    private final NimbusJwtDecoder jwtDecoder;

    @Autowired
    public GoogleJwtIdTokenVerifier(
            @Value("${app.google.client-id}") String googleClientId,
            @Value("${app.google.jwk-set-uri:https://www.googleapis.com/oauth2/v3/certs}") String jwkSetUri,
            Clock clock) {
        this(NimbusJwtDecoder.withJwkSetUri(jwkSetUri).build(), googleClientId, clock);
    }

    GoogleJwtIdTokenVerifier(NimbusJwtDecoder jwtDecoder, String googleClientId, Clock clock) {
        if (googleClientId == null || googleClientId.isBlank()) {
            throw new IllegalArgumentException("app.google.client-id must not be blank");
        }
        jwtDecoder.setJwtValidator(buildValidator(googleClientId.trim(), clock));
        this.jwtDecoder = jwtDecoder;
    }

    @Override
    public GoogleIdentity verify(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw new InvalidGoogleTokenException("Google ID token must not be blank");
        }
        try {
            Jwt jwt = jwtDecoder.decode(idToken);
            return extractIdentity(jwt);
        } catch (BadJwtException ex) {
            log.debug("Google ID token rejected: {}", ex.getMessage());
            throw new InvalidGoogleTokenException("Google ID token validation failed", ex);
        } catch (JwtException ex) {
            log.warn("Google ID token verification infrastructure error: {}", ex.getClass().getSimpleName());
            throw new InvalidGoogleTokenException("Google ID token validation failed", ex);
        }
    }

    private static OAuth2TokenValidator<Jwt> buildValidator(String expectedClientId, Clock clock) {
        OAuth2TokenValidator<Jwt> expirationRequiredValidator = jwt -> jwt.getExpiresAt() != null
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "Google ID token must contain exp claim", null));

        JwtTimestampValidator timestampValidator = new JwtTimestampValidator(CLOCK_SKEW);
        timestampValidator.setClock(clock);

        OAuth2TokenValidator<Jwt> issuerValidator = jwt -> {
            String issuer = jwt.getClaimAsString("iss");
            if (issuer != null && GOOGLE_ISSUERS.contains(issuer)) {
                return OAuth2TokenValidatorResult.success();
            }
            return OAuth2TokenValidatorResult.failure(
                    new OAuth2Error("invalid_token", "Unexpected Google ID token issuer", null));
        };

        OAuth2TokenValidator<Jwt> audienceValidator = jwt -> {
            List<String> audience = jwt.getAudience();
            if (audience != null && audience.contains(expectedClientId)) {
                return OAuth2TokenValidatorResult.success();
            }
            return OAuth2TokenValidatorResult.failure(
                    new OAuth2Error("invalid_token", "Google ID token audience does not match client ID", null));
        };

        return new DelegatingOAuth2TokenValidator<>(
                expirationRequiredValidator, timestampValidator, issuerValidator, audienceValidator);
    }

    private static GoogleIdentity extractIdentity(Jwt jwt) {
        String subject = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        Object emailVerified = jwt.getClaim("email_verified");

        if (subject == null || subject.isBlank() || subject.trim().length() > MAX_SUB_LENGTH) {
            throw new InvalidGoogleTokenException("Google ID token has invalid subject claim");
        }
        if (email == null || email.isBlank() || email.trim().length() > MAX_EMAIL_LENGTH) {
            throw new InvalidGoogleTokenException("Google ID token has invalid email claim");
        }
        if (!Boolean.TRUE.equals(emailVerified)) {
            throw new InvalidGoogleTokenException("Google account email is not verified");
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        String rawName = jwt.getClaimAsString("name");
        String resolvedName = (rawName == null || rawName.isBlank()) ? normalizedEmail : rawName.trim();
        if (resolvedName.length() > MAX_NAME_LENGTH) {
            resolvedName = resolvedName.substring(0, MAX_NAME_LENGTH);
        }
        String picture = jwt.getClaimAsString("picture");
        if (picture != null && picture.trim().length() > MAX_PICTURE_URL_LENGTH) {
            picture = null;
        }

        String nonce = jwt.getClaim("nonce") instanceof String value ? value : null;
        return new GoogleIdentity(subject, normalizedEmail, resolvedName, picture, nonce);
    }
}
