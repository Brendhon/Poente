package com.poente.api.auth.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.InvalidGoogleTokenException;
import com.poente.api.auth.domain.port.GoogleIdTokenVerifier;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AccountDeletionIntegrationTest {

    private static final String DELETION = "/auth/me/deletion";
    private static final String CHALLENGE = DELETION + "/challenge";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private JdbcTemplate db;

    @MockitoBean
    private GoogleIdTokenVerifier googleVerifier;

    @Test
    void removesOwnedDataAndRevokesEveryOldSessionAcrossRecreation() throws Exception {
        GoogleIdentity owner = identity();
        Session first = signIn(owner);
        Session second = signIn(owner);
        Session other = signIn(identity());
        OwnedData mine = createOwnedData(first);
        OwnedData theirs = createOwnedData(other);
        String nonce = challenge(first);
        String credential = credential(owner, nonce);

        mvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("idToken", credential))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_GOOGLE_TOKEN"));
        confirm(first, Map.of("idToken", credential, "confirmed", true))
                .andExpect(status().isNoContent());
        assertData(mine, false);
        assertData(theirs, true);
        assertRevoked(first);
        assertRevoked(second);
        confirm(first, Map.of("idToken", credential, "confirmed", true))
                .andExpect(status().isUnauthorized());

        Session recreated = signIn(owner);
        assertThat(recreated.id()).isNotEqualTo(first.id());
        assertRevoked(first);
        assertRevoked(second);
        mvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, recreated.bearer()))
                .andExpect(status().isOk());
        mvc.perform(get("/trips").header(HttpHeaders.AUTHORIZATION, recreated.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty());
        confirm(recreated, Map.of("idToken", credential, "confirmed", true))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DELETION_REAUTH_REQUIRED"));
    }

    @Test
    void requiresBearerConfirmationAndFreshCredentialFromSameGoogleAccount() throws Exception {
        GoogleIdentity owner = identity();
        GoogleIdentity otherIdentity = identity();
        Session session = signIn(owner);
        Session other = signIn(otherIdentity);
        OwnedData owned = createOwnedData(session);
        OwnedData otherOwned = createOwnedData(other);
        String firstNonce = challenge(session);
        String oldCredential = credential(owner, firstNonce);
        String nonce = challenge(session);
        String freshCredential = credential(owner, nonce);

        mvc.perform(post(CHALLENGE)).andExpect(status().isUnauthorized());
        mvc.perform(post(DELETION).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        confirm(session, Map.of("idToken", freshCredential))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        confirm(session, Map.of("idToken", freshCredential, "confirmed", false))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        confirm(session, Map.of("idToken", freshCredential, "confirmed", "true"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        confirm(session, Map.of("idToken", freshCredential, "confirmed", 1))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        confirm(session, Map.of("idToken", credential(otherIdentity, nonce), "confirmed", true))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("GOOGLE_ACCOUNT_MISMATCH"));
        confirm(other, Map.of("idToken", freshCredential, "confirmed", true))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("GOOGLE_ACCOUNT_MISMATCH"));
        assertReauthRequired(session, credential(owner, null));
        assertReauthRequired(session, oldCredential);
        String invalidToken = UUID.randomUUID().toString();
        when(googleVerifier.verify(invalidToken)).thenThrow(new InvalidGoogleTokenException("Untrusted token"));
        assertReauthRequired(session, invalidToken);

        db.update("UPDATE users SET deletion_nonce_expires_at = CURRENT_TIMESTAMP WHERE id = ?", session.id());
        assertReauthRequired(session, freshCredential);
        assertData(owned, true);
        assertData(otherOwned, true);
    }

    @Test
    void rollsBackEveryRemovalOnDatabaseFailureAndAllowsRetry() throws Exception {
        GoogleIdentity owner = identity();
        Session session = signIn(owner);
        OwnedData owned = createOwnedData(session);
        String credential = credential(owner, challenge(session));
        String guardTable = "af19_guard_" + UUID.randomUUID().toString().replace("-", "");
        db.execute("CREATE TABLE " + guardTable
                + " (activity_id UUID REFERENCES trip_activities(id) ON DELETE RESTRICT)");
        try {
            db.update("INSERT INTO " + guardTable + " (activity_id) VALUES (?)", owned.activityId());
            confirm(session, Map.of("idToken", credential, "confirmed", true))
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.code").value("ACCOUNT_DELETION_FAILED"));
            assertData(owned, true);
            mvc.perform(get("/auth/me").header(HttpHeaders.AUTHORIZATION, session.bearer()))
                    .andExpect(status().isOk());
        } finally {
            db.execute("DROP TABLE " + guardTable);
        }

        confirm(session, Map.of("idToken", credential, "confirmed", true))
                .andExpect(status().isNoContent());
        assertData(owned, false);
    }

    private void assertRevoked(Session session) throws Exception {
        for (String path : new String[] {"/auth/me", "/trips"}) {
            mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, session.bearer()))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        }
    }

    private void assertReauthRequired(Session session, String credential) throws Exception {
        confirm(session, Map.of("idToken", credential, "confirmed", true))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DELETION_REAUTH_REQUIRED"));
    }

    private ResultActions confirm(Session session, Map<String, Object> payload) throws Exception {
        return mvc.perform(post(DELETION)
                .header(HttpHeaders.AUTHORIZATION, session.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(payload)));
    }

    private String challenge(Session session) throws Exception {
        var response = mvc.perform(post(CHALLENGE).header(HttpHeaders.AUTHORIZATION, session.bearer()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn()
                .getResponse();
        return json.readTree(response.getContentAsString()).get("nonce").asString();
    }

    private Session signIn(GoogleIdentity identity) throws Exception {
        var response = mvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("idToken", credential(identity, null)))))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse();
        JsonNode body = json.readTree(response.getContentAsString());
        return new Session(
                UUID.fromString(body.get("user").get("id").asString()),
                "Bearer " + body.get("accessToken").asString());
    }

    private String credential(GoogleIdentity identity, String nonce) {
        String token = UUID.randomUUID().toString();
        when(googleVerifier.verify(token))
                .thenReturn(new GoogleIdentity(identity.googleSub(), identity.email(), identity.name(), null, nonce));
        return token;
    }

    private GoogleIdentity identity() {
        String suffix = UUID.randomUUID().toString();
        return new GoogleIdentity("sub-" + suffix, suffix + "@example.com", "Viajante", null);
    }

    private OwnedData createOwnedData(Session session) {
        UUID tripId = UUID.randomUUID();
        UUID activityId = UUID.randomUUID();
        UUID savedId = UUID.randomUUID();
        db.update("INSERT INTO saved_travelers (id, owner_user_id, name) VALUES (?, ?, ?)",
                savedId, session.id(), "Viajante " + savedId);
        db.update("INSERT INTO user_profiles (user_id, created_at, updated_at) VALUES (?, now(), now())", session.id());
        db.update("""
                INSERT INTO trips (id, owner_user_id, name, country_code, country_name,
                                   start_date, end_date, created_at, updated_at)
                VALUES (?, ?, ?, 'BR', 'Brasil', CURRENT_DATE, CURRENT_DATE, now(), now())
                """, tripId, session.id(), "Viagem " + tripId);
        db.update("""
                INSERT INTO trip_activities (id, trip_id, type, title, start_date, end_date, created_at, updated_at)
                VALUES (?, ?, 'leisure', ?, CURRENT_DATE, CURRENT_DATE, now(), now())
                """, activityId, tripId, "Atividade " + activityId);
        return new OwnedData(session.id(), tripId, activityId, savedId);
    }

    private void assertData(OwnedData data, boolean present) {
        assertThat(db.queryForObject("SELECT EXISTS (SELECT 1 FROM users WHERE id = ?)", Boolean.class, data.userId()))
                .isEqualTo(present);
        assertThat(db.queryForObject(
                        "SELECT EXISTS (SELECT 1 FROM user_profiles WHERE user_id = ?)", Boolean.class, data.userId()))
                .isEqualTo(present);
        assertThat(db.queryForObject("SELECT EXISTS (SELECT 1 FROM saved_travelers WHERE id = ?)", Boolean.class, data.savedId()))
                .isEqualTo(present);
        assertThat(db.queryForObject("SELECT EXISTS (SELECT 1 FROM trips WHERE id = ?)", Boolean.class, data.tripId()))
                .isEqualTo(present);
        assertThat(db.queryForObject(
                        "SELECT EXISTS (SELECT 1 FROM trip_activities WHERE id = ?)", Boolean.class, data.activityId()))
                .isEqualTo(present);
    }

    private record Session(UUID id, String bearer) {}

    private record OwnedData(UUID userId, UUID tripId, UUID activityId, UUID savedId) {}
}
