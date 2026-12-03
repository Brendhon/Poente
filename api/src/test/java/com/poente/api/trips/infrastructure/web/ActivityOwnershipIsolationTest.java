package com.poente.api.trips.infrastructure.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

/** User B must never read, modify, or delete activities or itineraries belonging to user A. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ActivityOwnershipIsolationTest {

    private static final String TRIP_BODY = """
            {"name":"Viagem Privada","country":{"code":"PT","name":"Portugal"},
             "startDate":"2030-06-01","endDate":"2030-06-10"}
            """;
    private static final String ACTIVITY_BODY = """
            {"type":"leisure","title":"Museu Privado","startDate":"2030-06-02","endDate":"2030-06-02"}
            """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuthUserRepository authUserRepository;

    @Autowired
    private SessionTokenService sessionTokenService;

    @Test
    void foreignTripAndActivityIdsReturn404() throws Exception {
        String ownerAuth = bearerForNewUser();
        String intruderAuth = bearerForNewUser();
        String ownerTripId = createTrip(ownerAuth);
        String intruderTripId = createTrip(intruderAuth);
        String ownerActivityId = createActivity(ownerAuth, ownerTripId);

        // Intruder accessing owner's tripId directly
        mockMvc.perform(post("/trips/" + ownerTripId + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ACTIVITY_BODY))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(get("/trips/" + ownerTripId + "/activities/" + ownerActivityId)
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(put("/trips/" + ownerTripId + "/activities/" + ownerActivityId)
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ACTIVITY_BODY))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(delete("/trips/" + ownerTripId + "/activities/" + ownerActivityId)
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(post("/trips/" + ownerTripId + "/activities/" + ownerActivityId + "/enrich-place")
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(get("/trips/" + ownerTripId + "/itinerary")
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        // Intruder passing their own tripId with owner's activityId
        mockMvc.perform(get("/trips/" + intruderTripId + "/activities/" + ownerActivityId)
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACTIVITY_NOT_FOUND"));

        mockMvc.perform(put("/trips/" + intruderTripId + "/activities/" + ownerActivityId)
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ACTIVITY_BODY))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACTIVITY_NOT_FOUND"));

        mockMvc.perform(delete("/trips/" + intruderTripId + "/activities/" + ownerActivityId)
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACTIVITY_NOT_FOUND"));

        mockMvc.perform(post("/trips/" + intruderTripId + "/activities/" + ownerActivityId + "/enrich-place")
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACTIVITY_NOT_FOUND"));

        // Owner's activity remains untouched
        mockMvc.perform(get("/trips/" + ownerTripId + "/activities/" + ownerActivityId)
                        .header(HttpHeaders.AUTHORIZATION, ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Museu Privado"));
    }

    @Test
    void activityAndItineraryEndpointsRequireAuthentication() throws Exception {
        String auth = bearerForNewUser();
        String tripId = createTrip(auth);
        String activityId = createActivity(auth, tripId);

        mockMvc.perform(post("/trips/" + tripId + "/activities")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ACTIVITY_BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + activityId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(put("/trips/" + tripId + "/activities/" + activityId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ACTIVITY_BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(delete("/trips/" + tripId + "/activities/" + activityId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(post("/trips/" + tripId + "/activities/" + activityId + "/enrich-place"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/trips/" + tripId + "/itinerary")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer malformed.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    private String createTrip(String auth) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(TRIP_BODY))
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private String createActivity(String auth, String tripId) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips/" + tripId + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ACTIVITY_BODY))
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private String idOf(MvcResult result) throws Exception {
        return objectMapper
                .readTree(result.getResponse().getContentAsString())
                .get("id")
                .asString();
    }

    private String bearerForNewUser() {
        String suffix = UUID.randomUUID().toString();
        AuthUser user = authUserRepository.upsertByGoogleIdentity(new GoogleIdentity(
                "act-iso-sub-" + suffix, "act-iso-" + suffix + "@example.com", "Viajante", null));
        return "Bearer " + sessionTokenService.issue(user).accessToken();
    }
}
