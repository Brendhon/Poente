package com.poente.api.auth.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.InvalidGoogleTokenException;
import com.poente.api.auth.domain.port.GoogleIdTokenVerifier;
import com.poente.api.auth.domain.port.SessionTokenService;
import com.poente.api.auth.infrastructure.security.HmacSessionTokenService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SessionTokenService sessionTokenService;

    @Value("${app.session.jwt-secret}")
    private String jwtSecret;

    @MockitoBean
    private GoogleIdTokenVerifier googleIdTokenVerifier;

    @Test
    void googleSignInCreatesUserIssuesJwtAndMeReturnsProfile() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String googleToken = "valid-google-token-" + suffix;
        String email = "traveler-" + suffix + "@example.com";
        GoogleIdentity identity = new GoogleIdentity(
                "google-sub-" + suffix, email, "Ana Viajante", "https://example.com/ana.png");
        when(googleIdTokenVerifier.verify(googleToken)).thenReturn(identity);

        MvcResult signInResult = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(googleToken))))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresAt").isNotEmpty())
                .andExpect(jsonPath("$.user.id").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.name").value("Ana Viajante"))
                .andExpect(jsonPath("$.user.pictureUrl").value("https://example.com/ana.png"))
                .andReturn();

        JsonNode body = objectMapper.readTree(signInResult.getResponse().getContentAsString());
        String accessToken = body.get("accessToken").asString();
        String userId = body.get("user").get("id").asString();
        assertThat(body.get("user").has("preferredLocale")).isTrue();
        assertThat(body.get("user").get("preferredLocale").isNull()).isTrue();

        MvcResult meResult = mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId))
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.name").value("Ana Viajante"))
                .andExpect(jsonPath("$.pictureUrl").value("https://example.com/ana.png"))
                .andReturn();

        JsonNode meBody = objectMapper.readTree(meResult.getResponse().getContentAsString());
        assertThat(meBody.has("preferredLocale")).isTrue();
        assertThat(meBody.get("preferredLocale").isNull()).isTrue();
    }

    @Test
    void googleSignInUpsertIsIdempotentAndUpdatesExistingUser() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String googleSub = "google-sub-" + suffix;
        String firstToken = "token-first-" + suffix;
        String secondToken = "token-second-" + suffix;

        when(googleIdTokenVerifier.verify(firstToken))
                .thenReturn(new GoogleIdentity(googleSub, "first-" + suffix + "@example.com", "Nome Inicial", null));
        when(googleIdTokenVerifier.verify(secondToken))
                .thenReturn(new GoogleIdentity(
                        googleSub,
                        "updated-" + suffix + "@example.com",
                        "Nome Atualizado",
                        "https://example.com/new.png"));

        MvcResult firstResult = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(firstToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.pictureUrl").doesNotExist())
                .andReturn();

        String firstUserId = objectMapper
                .readTree(firstResult.getResponse().getContentAsString())
                .get("user")
                .get("id")
                .asString();

        MvcResult secondResult = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(secondToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(firstUserId))
                .andExpect(jsonPath("$.user.email").value("updated-" + suffix + "@example.com"))
                .andExpect(jsonPath("$.user.name").value("Nome Atualizado"))
                .andExpect(jsonPath("$.user.pictureUrl").value("https://example.com/new.png"))
                .andReturn();

        String refreshedToken = objectMapper
                .readTree(secondResult.getResponse().getContentAsString())
                .get("accessToken")
                .asString();

        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + refreshedToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(firstUserId))
                .andExpect(jsonPath("$.email").value("updated-" + suffix + "@example.com"))
                .andExpect(jsonPath("$.name").value("Nome Atualizado"))
                .andExpect(jsonPath("$.pictureUrl").value("https://example.com/new.png"));

        String thirdToken = "token-third-" + suffix;
        when(googleIdTokenVerifier.verify(thirdToken))
                .thenReturn(new GoogleIdentity(googleSub, "updated-" + suffix + "@example.com", "Sem Foto", null));

        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(thirdToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(firstUserId))
                .andExpect(jsonPath("$.user.name").value("Sem Foto"))
                .andExpect(jsonPath("$.user.pictureUrl").doesNotExist());
    }

    @Test
    void googleSignInReturnsStructured401WhenGoogleTokenIsInvalid() throws Exception {
        String invalidToken = "secret-invalid-google-token-" + UUID.randomUUID();
        when(googleIdTokenVerifier.verify(invalidToken))
                .thenThrow(new InvalidGoogleTokenException("Invalid signature"));

        MvcResult result = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(invalidToken))))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.error").value("Unauthorized"))
                .andExpect(jsonPath("$.code").value("INVALID_GOOGLE_TOKEN"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(invalidToken);
    }

    @Test
    void googleSignInReturns400ForBlankOversizedOrMalformedRequests() throws Exception {
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        String oversized = "a".repeat(4097);
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(oversized))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void meRejectsMissingMalformedWrongSecretExpiredAndUnknownUserTokensWith401() throws Exception {
        mockMvc.perform(get("/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Basic dXNlcjpwYXNz"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer malformed.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        AuthUser phantomUser = new AuthUser(
                UUID.randomUUID(),
                "ghost-sub-" + UUID.randomUUID(),
                "ghost-" + UUID.randomUUID() + "@example.com",
                "Ghost User",
                null,
                null,
                Instant.now(),
                Instant.now());

        HmacSessionTokenService wrongSecretIssuer = new HmacSessionTokenService(
                "different-secret-value-that-is-at-least-32-bytes", Duration.ofDays(7), Clock.systemUTC());
        String wrongSecretToken = wrongSecretIssuer.issue(phantomUser).accessToken();
        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + wrongSecretToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        Clock pastClock = Clock.fixed(Instant.now().minus(Duration.ofDays(8)), ZoneOffset.UTC);
        HmacSessionTokenService expiredIssuer =
                new HmacSessionTokenService(jwtSecret, Duration.ofDays(7), pastClock);
        String expiredToken = expiredIssuer.issue(phantomUser).accessToken();
        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + expiredToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        String unknownUserToken = sessionTokenService.issue(phantomUser).accessToken();
        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + unknownUserToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void googleSignInSucceedsEvenWhenStaleBearerHeaderIsPresent() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String googleToken = "valid-google-token-stale-header-" + suffix;
        when(googleIdTokenVerifier.verify(googleToken))
                .thenReturn(new GoogleIdentity("google-sub-" + suffix, "stale-" + suffix + "@example.com", "Ana", null));

        mockMvc.perform(post("/auth/google")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer invalid.stale.token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(googleToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty());
    }

    @Test
    void openApiAppliesBearerSecurityToMeAndKeepsGooglePublic() throws Exception {
        MvcResult result = mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode doc = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode meGet = doc.path("paths").path("/auth/me").path("get");
        JsonNode meLocalePut = doc.path("paths").path("/auth/me/locale").path("put");
        JsonNode googlePost = doc.path("paths").path("/auth/google").path("post");

        assertThat(meGet.path("security").isArray()).isTrue();
        assertThat(meGet.path("security").get(0).has("bearerAuth")).isTrue();
        assertThat(meLocalePut.path("security").isArray()).isTrue();
        assertThat(meLocalePut.path("security").get(0).has("bearerAuth")).isTrue();
        assertThat(googlePost.has("security")).isFalse();
    }

    @Test
    void updatePreferredLocalePersistsIsIdempotentAndSurvivesGoogleReLogin() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String googleSub = "google-sub-locale-" + suffix;
        String email = "locale-" + suffix + "@example.com";
        String firstToken = "locale-google-1-" + suffix;
        String secondToken = "locale-google-2-" + suffix;

        when(googleIdTokenVerifier.verify(firstToken))
                .thenReturn(new GoogleIdentity(googleSub, email, "Ana Locale", null));
        when(googleIdTokenVerifier.verify(secondToken))
                .thenReturn(new GoogleIdentity(googleSub, email, "Ana Locale", null));

        MvcResult signInResult = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(firstToken))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode signInBody = objectMapper.readTree(signInResult.getResponse().getContentAsString());
        String accessToken = signInBody.get("accessToken").asString();
        String userId = signInBody.get("user").get("id").asString();

        MvcResult firstPut = mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferredLocaleRequest("en"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId))
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.name").value("Ana Locale"))
                .andExpect(jsonPath("$.preferredLocale").value("en"))
                .andReturn();

        MvcResult secondPut = mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferredLocaleRequest("en"))))
                .andExpect(status().isOk())
                .andReturn();

        assertThat(secondPut.getResponse().getContentAsString())
                .isEqualTo(firstPut.getResponse().getContentAsString());

        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLocale").value("en"));

        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(secondToken))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(userId))
                .andExpect(jsonPath("$.user.preferredLocale").value("en"));

        mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdatePreferredLocaleRequest("pt-BR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLocale").value("pt-BR"));
    }

    @Test
    void updatePreferredLocaleRejectsInvalidPayloadsWith400AndUnauthenticatedWith401() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String googleToken = "locale-validation-" + suffix;
        when(googleIdTokenVerifier.verify(googleToken))
                .thenReturn(new GoogleIdentity(
                        "google-sub-val-" + suffix, "val-" + suffix + "@example.com", "Ana Val", null));

        MvcResult signInResult = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(googleToken))))
                .andExpect(status().isOk())
                .andReturn();

        String accessToken = objectMapper
                .readTree(signInResult.getResponse().getContentAsString())
                .get("accessToken")
                .asString();

        for (String body : new String[] {
            "{\"preferredLocale\":\"fr-FR\"}",
            "{\"preferredLocale\":\"pt\"}",
            "{\"preferredLocale\":\"\"}",
            "{\"preferredLocale\":null}",
            "{}"
        }) {
            mockMvc.perform(put("/auth/me/locale")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }

        mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        mockMvc.perform(put("/auth/me/locale")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLocale\":\"en\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer malformed.jwt.token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLocale\":\"en\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        AuthUser phantomUser = new AuthUser(
                UUID.randomUUID(),
                "ghost-locale-sub-" + UUID.randomUUID(),
                "ghost-locale-" + UUID.randomUUID() + "@example.com",
                "Ghost Locale",
                null,
                null,
                Instant.now(),
                Instant.now());
        String phantomToken = sessionTokenService.issue(phantomUser).accessToken();
        mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + phantomToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLocale\":\"en\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void updatePreferredLocaleIsIsolatedBetweenUsers() throws Exception {
        String suffix = UUID.randomUUID().toString();
        String tokenA = "locale-user-a-" + suffix;
        String tokenB = "locale-user-b-" + suffix;
        when(googleIdTokenVerifier.verify(tokenA))
                .thenReturn(new GoogleIdentity("sub-a-" + suffix, "a-" + suffix + "@example.com", "User A", null));
        when(googleIdTokenVerifier.verify(tokenB))
                .thenReturn(new GoogleIdentity("sub-b-" + suffix, "b-" + suffix + "@example.com", "User B", null));

        String jwtA = objectMapper
                .readTree(mockMvc.perform(post("/auth/google")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(new GoogleSignInRequest(tokenA))))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString())
                .get("accessToken")
                .asString();
        String jwtB = objectMapper
                .readTree(mockMvc.perform(post("/auth/google")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(new GoogleSignInRequest(tokenB))))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString())
                .get("accessToken")
                .asString();

        mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLocale\":\"en\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLocale").value("en"));

        MvcResult userBMe = mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtB))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode userBNode = objectMapper.readTree(userBMe.getResponse().getContentAsString());
        assertThat(userBNode.has("preferredLocale")).isTrue();
        assertThat(userBNode.get("preferredLocale").isNull()).isTrue();

        mockMvc.perform(put("/auth/me/locale")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredLocale\":\"pt-BR\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLocale").value("pt-BR"));

        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLocale").value("en"));
        mockMvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredLocale").value("pt-BR"));
    }
}
