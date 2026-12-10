package com.poente.api.auth.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.GoogleIdTokenVerifier;
import com.poente.api.auth.domain.port.SessionTokenService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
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
class UserProfileIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SessionTokenService sessionTokenService;

    @MockitoBean
    private GoogleIdTokenVerifier googleIdTokenVerifier;

    private String signInNewUser(String label) throws Exception {
        String suffix = UUID.randomUUID().toString();
        String googleToken = "google-token-" + label + "-" + suffix;
        when(googleIdTokenVerifier.verify(googleToken))
                .thenReturn(new GoogleIdentity(
                        "sub-" + label + "-" + suffix,
                        label + "-" + suffix + "@example.com",
                        "User " + label,
                        null));

        MvcResult result = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new GoogleSignInRequest(googleToken))))
                .andExpect(status().isOk())
                .andReturn();

        return objectMapper
                .readTree(result.getResponse().getContentAsString())
                .get("accessToken")
                .asString();
    }

    @Test
    void getProfileReturnsCleanDefaultsAndPutPersistsCompletionAndSkipTransitions() throws Exception {
        String token = signInNewUser("onboarding");

        mockMvc.perform(get("/profile").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.birthDate").doesNotExist())
                .andExpect(jsonPath("$.mobilityAccessibility").value("none"))
                .andExpect(jsonPath("$.mobilityAccessibilityNote").doesNotExist())
                .andExpect(jsonPath("$.travelInterests").isArray())
                .andExpect(jsonPath("$.travelInterests").isEmpty())
                .andExpect(jsonPath("$.preferredPace").doesNotExist())
                .andExpect(jsonPath("$.onboardingCompletedAt").doesNotExist())
                .andExpect(jsonPath("$.onboardingSkippedAt").doesNotExist());

        String skipPayload = """
                {
                  "mobilityAccessibility": "none",
                  "travelInterests": [],
                  "onboardingAction": "skip"
                }
                """;
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(skipPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.onboardingSkippedAt").isNotEmpty())
                .andExpect(jsonPath("$.onboardingCompletedAt").doesNotExist());

        String completePayload = """
                {
                  "birthDate": "1992-06-15",
                  "mobilityAccessibility": "limited_walking",
                  "mobilityAccessibilityNote": "  Evitar longas subidas  ",
                  "travelInterests": ["Gastronomy", "Culture", "gastronomy"],
                  "preferredPace": "balanced",
                  "onboardingAction": "complete"
                }
                """;
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(completePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.birthDate").value("1992-06-15"))
                .andExpect(jsonPath("$.mobilityAccessibility").value("limited_walking"))
                .andExpect(jsonPath("$.mobilityAccessibilityNote").value("Evitar longas subidas"))
                .andExpect(jsonPath("$.travelInterests.length()").value(2))
                .andExpect(jsonPath("$.travelInterests[0]").value("gastronomy"))
                .andExpect(jsonPath("$.travelInterests[1]").value("culture"))
                .andExpect(jsonPath("$.preferredPace").value("balanced"))
                .andExpect(jsonPath("$.onboardingCompletedAt").isNotEmpty())
                .andExpect(jsonPath("$.onboardingSkippedAt").doesNotExist());

        mockMvc.perform(get("/profile").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.birthDate").value("1992-06-15"))
                .andExpect(jsonPath("$.mobilityAccessibility").value("limited_walking"))
                .andExpect(jsonPath("$.mobilityAccessibilityNote").value("Evitar longas subidas"))
                .andExpect(jsonPath("$.preferredPace").value("balanced"))
                .andExpect(jsonPath("$.onboardingCompletedAt").isNotEmpty())
                .andExpect(jsonPath("$.onboardingSkippedAt").doesNotExist());

        String clearOptionalFieldsPayload = """
                {
                  "birthDate": null,
                  "mobilityAccessibility": "none",
                  "mobilityAccessibilityNote": null,
                  "travelInterests": [],
                  "preferredPace": null
                }
                """;
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(clearOptionalFieldsPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.birthDate").doesNotExist())
                .andExpect(jsonPath("$.mobilityAccessibility").value("none"))
                .andExpect(jsonPath("$.mobilityAccessibilityNote").doesNotExist())
                .andExpect(jsonPath("$.travelInterests").isEmpty())
                .andExpect(jsonPath("$.preferredPace").doesNotExist())
                .andExpect(jsonPath("$.onboardingCompletedAt").isNotEmpty());
    }

    @Test
    void profileIsStrictlyIsolatedPerAuthenticatedUser() throws Exception {
        String tokenA = signInNewUser("user-a");
        String tokenB = signInNewUser("user-b");

        String payloadA = """
                {
                  "birthDate": "1988-03-21",
                  "mobilityAccessibility": "wheelchair",
                  "mobilityAccessibilityNote": "Acesso sem degraus",
                  "travelInterests": ["culture", "history"],
                  "preferredPace": "relaxed",
                  "onboardingAction": "complete"
                }
                """;
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadA))
                .andExpect(status().isOk());

        mockMvc.perform(get("/profile").header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.birthDate").doesNotExist())
                .andExpect(jsonPath("$.mobilityAccessibility").value("none"))
                .andExpect(jsonPath("$.mobilityAccessibilityNote").doesNotExist())
                .andExpect(jsonPath("$.travelInterests").isEmpty())
                .andExpect(jsonPath("$.preferredPace").doesNotExist())
                .andExpect(jsonPath("$.onboardingCompletedAt").doesNotExist());

        String payloadB = """
                {
                  "mobilityAccessibility": "none",
                  "travelInterests": ["adventure"],
                  "preferredPace": "intense"
                }
                """;
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredPace").value("intense"))
                .andExpect(jsonPath("$.onboardingCompletedAt").isNotEmpty());

        mockMvc.perform(get("/profile").header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.birthDate").value("1988-03-21"))
                .andExpect(jsonPath("$.mobilityAccessibility").value("wheelchair"))
                .andExpect(jsonPath("$.mobilityAccessibilityNote").value("Acesso sem degraus"))
                .andExpect(jsonPath("$.preferredPace").value("relaxed"))
                .andExpect(jsonPath("$.travelInterests[0]").value("culture"));
    }

    @Test
    void profileRejectsInvalidPayloadsWith400() throws Exception {
        String token = signInNewUser("validation");

        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"birthDate\":\"2099-01-01\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"birthDate\":\"1899-12-31\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        String oversizedInterest = "x".repeat(51);
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateUserProfileRequest(
                                null, "none", null, List.of(oversizedInterest), null, null))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobilityAccessibility\":\"invalid_value\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"preferredPace\":\"invalid_pace\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"onboardingAction\":\"invalid_action\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        String oversizedNote = "a".repeat(501);
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateUserProfileRequest(
                                null, "none", oversizedNote, List.of(), null, null))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        List<String> tooManyInterests =
                IntStream.range(0, 21).mapToObj(i -> "tag-" + i).toList();
        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new UpdateUserProfileRequest(
                                null, "none", null, tooManyInterests, null, null))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{broken-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void profileRejectsUnauthenticatedAndUnknownUserTokensWith401() throws Exception {
        mockMvc.perform(get("/profile"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(put("/profile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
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
        String phantomToken = sessionTokenService.issue(phantomUser).accessToken();

        mockMvc.perform(get("/profile").header(HttpHeaders.AUTHORIZATION, "Bearer " + phantomToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(put("/profile")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + phantomToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void openApiAppliesBearerSecurityToProfileEndpoints() throws Exception {
        MvcResult result = mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode doc = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode profileGet = doc.path("paths").path("/profile").path("get");
        JsonNode profilePut = doc.path("paths").path("/profile").path("put");

        assertThat(profileGet.path("security").isArray()).isTrue();
        assertThat(profileGet.path("security").get(0).has("bearerAuth")).isTrue();
        assertThat(profilePut.path("security").isArray()).isTrue();
        assertThat(profilePut.path("security").get(0).has("bearerAuth")).isTrue();
    }
}
