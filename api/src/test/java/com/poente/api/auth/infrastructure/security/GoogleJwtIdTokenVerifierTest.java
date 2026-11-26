package com.poente.api.auth.infrastructure.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.InvalidGoogleTokenException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Date;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

class GoogleJwtIdTokenVerifierTest {

    private static final String CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
    private static final Instant FIXED_NOW = Instant.parse("2026-11-26T12:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    private static KeyPair trustedKeyPair;
    private static KeyPair untrustedKeyPair;

    @BeforeAll
    static void generateKeys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        trustedKeyPair = generator.generateKeyPair();
        untrustedKeyPair = generator.generateKeyPair();
    }

    @Test
    void verifiesValidGoogleIdTokenWithHttpsIssuer() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();
        String token = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "Ana.Silva@Example.COM")
                        .claim("email_verified", true)
                        .claim("name", "Ana Silva")
                        .claim("picture", "https://lh3.googleusercontent.com/a/photo")
                        .build());

        GoogleIdentity identity = verifier.verify(token);

        assertThat(identity.googleSub()).isEqualTo("google-sub-123");
        assertThat(identity.email()).isEqualTo("ana.silva@example.com");
        assertThat(identity.name()).isEqualTo("Ana Silva");
        assertThat(identity.pictureUrl()).isEqualTo("https://lh3.googleusercontent.com/a/photo");
    }

    @Test
    void verifiesValidTokenWithShortIssuerAndFallsBackNameToEmail() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();
        String token = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-456")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "traveler@example.com")
                        .claim("email_verified", true)
                        .build());

        GoogleIdentity identity = verifier.verify(token);

        assertThat(identity.googleSub()).isEqualTo("google-sub-456");
        assertThat(identity.email()).isEqualTo("traveler@example.com");
        assertThat(identity.name()).isEqualTo("traveler@example.com");
        assertThat(identity.pictureUrl()).isNull();
    }

    @Test
    void rejectsWrongAudience() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();
        String token = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience("different-client-id")
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", true)
                        .build());

        assertThatThrownBy(() -> verifier.verify(token)).isInstanceOf(InvalidGoogleTokenException.class);
    }

    @Test
    void rejectsWrongIssuer() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();
        String token = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://evil.example.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", true)
                        .build());

        assertThatThrownBy(() -> verifier.verify(token)).isInstanceOf(InvalidGoogleTokenException.class);
    }

    @Test
    void rejectsExpiredToken() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();
        String token = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW.minusSeconds(7200)))
                        .expirationTime(Date.from(FIXED_NOW.minusSeconds(120)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", true)
                        .build());

        assertThatThrownBy(() -> verifier.verify(token)).isInstanceOf(InvalidGoogleTokenException.class);
    }

    @Test
    void rejectsUnverifiedEmail() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();
        String token = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", false)
                        .build());

        assertThatThrownBy(() -> verifier.verify(token)).isInstanceOf(InvalidGoogleTokenException.class);
    }

    @Test
    void rejectsUntrustedSignatureAndMalformedTokens() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();
        String untrustedToken = signToken(
                untrustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", true)
                        .build());

        assertThatThrownBy(() -> verifier.verify(untrustedToken)).isInstanceOf(InvalidGoogleTokenException.class);
        assertThatThrownBy(() -> verifier.verify("not-a-jwt")).isInstanceOf(InvalidGoogleTokenException.class);
        assertThatThrownBy(() -> verifier.verify("   ")).isInstanceOf(InvalidGoogleTokenException.class);
    }

    @Test
    void rejectsMissingExpirationFutureNotBeforeAndMissingOrStringEmailVerified() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();

        String missingExp = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", true)
                        .build());
        assertThatThrownBy(() -> verifier.verify(missingExp)).isInstanceOf(InvalidGoogleTokenException.class);

        String futureNbf = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .notBeforeTime(Date.from(FIXED_NOW.plusSeconds(120)))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", true)
                        .build());
        assertThatThrownBy(() -> verifier.verify(futureNbf)).isInstanceOf(InvalidGoogleTokenException.class);

        String missingEmailVerified = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .build());
        assertThatThrownBy(() -> verifier.verify(missingEmailVerified))
                .isInstanceOf(InvalidGoogleTokenException.class);

        String stringEmailVerified = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", "true")
                        .build());
        assertThatThrownBy(() -> verifier.verify(stringEmailVerified))
                .isInstanceOf(InvalidGoogleTokenException.class);
    }

    @Test
    void enforcesClaimLengthBoundsAndTruncatesLongFallbackName() throws Exception {
        GoogleJwtIdTokenVerifier verifier = newVerifier();

        String longEmail = "a".repeat(260) + "@example.com";
        String longPicture = "https://example.com/" + "p".repeat(2050);
        String longFallbackToken = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-long-email")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", longEmail)
                        .claim("email_verified", true)
                        .claim("picture", longPicture)
                        .build());

        GoogleIdentity identity = verifier.verify(longFallbackToken);
        assertThat(identity.email()).isEqualTo(longEmail);
        assertThat(identity.name()).hasSize(255).isEqualTo(longEmail.substring(0, 255));
        assertThat(identity.pictureUrl()).isNull();

        String oversizedSubToken = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("s".repeat(256))
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "ana@example.com")
                        .claim("email_verified", true)
                        .build());
        assertThatThrownBy(() -> verifier.verify(oversizedSubToken)).isInstanceOf(InvalidGoogleTokenException.class);

        String oversizedEmailToken = signToken(
                trustedKeyPair,
                new JWTClaimsSet.Builder()
                        .issuer("https://accounts.google.com")
                        .audience(CLIENT_ID)
                        .subject("google-sub-123")
                        .issueTime(Date.from(FIXED_NOW))
                        .expirationTime(Date.from(FIXED_NOW.plusSeconds(3600)))
                        .claim("email", "a".repeat(315) + "@example.com")
                        .claim("email_verified", true)
                        .build());
        assertThatThrownBy(() -> verifier.verify(oversizedEmailToken)).isInstanceOf(InvalidGoogleTokenException.class);
    }

    @Test
    void failsFastWhenClientIdIsBlank() {
        NimbusJwtDecoder decoder =
                NimbusJwtDecoder.withPublicKey((RSAPublicKey) trustedKeyPair.getPublic()).build();

        assertThatThrownBy(() -> new GoogleJwtIdTokenVerifier(decoder, "   ", FIXED_CLOCK))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("client-id");
    }

    private static GoogleJwtIdTokenVerifier newVerifier() {
        NimbusJwtDecoder decoder =
                NimbusJwtDecoder.withPublicKey((RSAPublicKey) trustedKeyPair.getPublic()).build();
        return new GoogleJwtIdTokenVerifier(decoder, CLIENT_ID, FIXED_CLOCK);
    }

    private static String signToken(KeyPair keyPair, JWTClaimsSet claims) throws JOSEException {
        SignedJWT signedJwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims);
        signedJwt.sign(new RSASSASigner(keyPair.getPrivate()));
        return signedJwt.serialize();
    }
}
