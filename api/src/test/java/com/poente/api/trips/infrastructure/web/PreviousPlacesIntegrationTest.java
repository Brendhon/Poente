package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Places from the traveler's other trips, scoped to the owner and ranked by destination. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PreviousPlacesIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuthUserRepository authUserRepository;

    @Autowired
    private SessionTokenService sessionTokenService;

    @Test
    void listsOwnPlacesFromOtherTripsWithSharedDestinationFirst() throws Exception {
        String owner = bearerForNewUser();
        String stranger = bearerForNewUser();
        String current = createTrip(owner, "PT", "Lisboa");
        createActivity(owner, current, "current-place", null);
        createActivity(owner, createTrip(owner, "FR", "Paris"), "paris-bistro", null);
        createActivity(owner, createTrip(owner, "PT", "lisboa"), "lisbon-cafe", "\"2026-05-14\"");
        createActivity(stranger, createTrip(stranger, "PT", "Lisboa"), "stranger-cafe", null);

        mockMvc.perform(get("/trips/" + current + "/previous-places").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].place.placeId").value("lisbon-cafe"))
                .andExpect(jsonPath("$.items[0].place.displayName").value("Lugar lisbon-cafe"))
                .andExpect(jsonPath("$.items[0].place.formattedAddress").value("Rua lisbon-cafe, 1"))
                .andExpect(jsonPath("$.items[0].place.openingHoursAsOf").value("2026-05-14"))
                .andExpect(jsonPath("$.items[0].match").value("DESTINATION"))
                .andExpect(jsonPath("$.items[0].tripName").value("Viagem lisboa"))
                .andExpect(jsonPath("$.items[1].place.placeId").value("paris-bistro"))
                .andExpect(jsonPath("$.items[1].place.openingHoursAsOf").isNotEmpty())
                .andExpect(jsonPath("$.items[1].match").value("OTHER"));
    }

    @Test
    void emptyWhenNoOtherTripHasPlaces() throws Exception {
        String owner = bearerForNewUser();
        String current = createTrip(owner, "PT", "Lisboa");
        createTrip(owner, "PT", "Porto");

        mockMvc.perform(get("/trips/" + current + "/previous-places").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void foreignTripReturns404AndAnonymousReturns401() throws Exception {
        String owner = bearerForNewUser();
        String intruder = bearerForNewUser();
        String ownerTrip = createTrip(owner, "PT", "Lisboa");

        mockMvc.perform(get("/trips/" + ownerTrip + "/previous-places").header(HttpHeaders.AUTHORIZATION, intruder))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(get("/trips/" + ownerTrip + "/previous-places"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void openApiDocumentsPreviousPlacesWithBearerSecurity() throws Exception {
        MvcResult result =
                mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn();
        JsonNode operation = objectMapper
                .readTree(result.getResponse().getContentAsString())
                .path("paths")
                .path("/trips/{tripId}/previous-places")
                .path("get");

        assertThat(operation.isMissingNode()).isFalse();
        assertThat(operation.path("tags").get(0).asString()).isEqualTo("Trips");
        assertThat(operation.path("security").get(0).has("bearerAuth")).isTrue();
    }

    private String createTrip(String auth, String country, String destination) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Viagem %s","country":{"code":"%s","name":"País"},
                                 "destinations":["%s"],"startDate":"2030-06-01","endDate":"2030-06-10"}
                                """.formatted(destination, country, destination)))
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private void createActivity(String auth, String tripId, String placeId, String openingHoursAsOf)
            throws Exception {
        mockMvc.perform(post("/trips/" + tripId + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(activityBody(placeId, openingHoursAsOf)))
                .andExpect(status().isCreated());
    }

    private static String activityBody(String placeId, String openingHoursAsOf) {
        return """
                {"type":"food","title":"Café","startDate":"2030-06-02","endDate":"2030-06-02",
                 "place":{"placeId":"%s","displayName":"Lugar %s","formattedAddress":"Rua %s, 1",
                          "weekdayDescriptions":["segunda-feira: 08:00 – 18:00"],"openingHoursAsOf":%s}}
                """.formatted(placeId, placeId, placeId, openingHoursAsOf);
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
                "prev-place-sub-" + suffix, "prev-place-" + suffix + "@example.com", "Viajante", null));
        return "Bearer " + sessionTokenService.issue(user).accessToken();
    }
}
