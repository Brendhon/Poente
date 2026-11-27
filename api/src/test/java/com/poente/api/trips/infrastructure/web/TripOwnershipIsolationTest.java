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

/** User B must never read, modify, delete, or list a trip owned by user A. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TripOwnershipIsolationTest {

    private static final String ORIGINAL_BODY = """
            {"name":"Viagem da Ana","description":"Roteiro privado da Ana","country":{"code":"PT","name":"Portugal"},
             "destinations":["Lisboa"],"startDate":"2030-06-01","endDate":"2030-06-10",
             "profile":{"travelerCount":2,"groupComposition":"couple","budgetTier":"comfort","pace":"balanced",
              "tripInterests":["gastronomy"],"groupConstraints":"Hotel silencioso"}}
            """;
    private static final String HIJACK_BODY = """
            {"name":"Sequestrada","country":{"code":"BR","name":"Brasil"},
             "startDate":"2030-07-01","endDate":"2030-07-02"}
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
    void foreignTripIsInvisibleAndImmutableForAnotherUser() throws Exception {
        String ownerAuth = bearerForNewUser();
        String intruderAuth = bearerForNewUser();
        String tripId = createTrip(ownerAuth);

        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Not Found"))
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, intruderAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(HIJACK_BODY))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mockMvc.perform(delete("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, intruderAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        for (String filter : new String[] {"all", "active", "future", "past"}) {
            mockMvc.perform(get("/trips").param("filter", filter).header(HttpHeaders.AUTHORIZATION, intruderAuth))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(0))
                    .andExpect(jsonPath("$.items").isEmpty());
        }

        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Viagem da Ana"))
                .andExpect(jsonPath("$.description").value("Roteiro privado da Ana"))
                .andExpect(jsonPath("$.country.code").value("PT"))
                .andExpect(jsonPath("$.startDate").value("2030-06-01"))
                .andExpect(jsonPath("$.profile.travelerCount").value(2))
                .andExpect(jsonPath("$.profile.groupConstraints").value("Hotel silencioso"));

        mockMvc.perform(get("/trips").header(HttpHeaders.AUTHORIZATION, ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(tripId));
    }

    @Test
    void foreignAndUnknownTripIdsAreIndistinguishable() throws Exception {
        String auth = bearerForNewUser();
        String unknownId = UUID.randomUUID().toString();

        mockMvc.perform(get("/trips/" + unknownId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(put("/trips/" + unknownId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(HIJACK_BODY))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(delete("/trips/" + unknownId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
    }

    @Test
    void tripEndpointsRequireAuthentication() throws Exception {
        String tripId = createTrip(bearerForNewUser());

        mockMvc.perform(get("/trips"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(post("/trips").contentType(MediaType.APPLICATION_JSON).content(ORIGINAL_BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(get("/trips/" + tripId))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(put("/trips/" + tripId).contentType(MediaType.APPLICATION_JSON).content(HIJACK_BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(delete("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, "Bearer malformed.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    private String createTrip(String auth) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ORIGINAL_BODY))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper
                .readTree(result.getResponse().getContentAsString())
                .get("id")
                .asString();
    }

    private String bearerForNewUser() {
        String suffix = UUID.randomUUID().toString();
        AuthUser user = authUserRepository.upsertByGoogleIdentity(
                new GoogleIdentity("isolation-sub-" + suffix, "isolation-" + suffix + "@example.com", "Viajante", null));
        return "Bearer " + sessionTokenService.issue(user).accessToken();
    }
}
