package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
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
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TripsIntegrationTest {

    // Matches the app.time-zone default; status assertions keep >= 1 day of margin around "today".
    private static final ZoneId APP_ZONE = ZoneId.of("America/Sao_Paulo");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuthUserRepository authUserRepository;

    @Autowired
    private SessionTokenService sessionTokenService;

    @Test
    void createFetchUpdateAndDeleteTrip() throws Exception {
        String auth = bearerForNewUser();
        LocalDate today = LocalDate.now(APP_ZONE);
        Map<String, Object> body = tripBody(" Férias em Portugal ", today.plusDays(30), today.plusDays(40));
        body.put("description", "Roteiro de dez dias entre Lisboa e Porto");
        body.put("destinations", List.of(" Lisboa ", "Porto"));

        MvcResult created = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.name").value("Férias em Portugal"))
                .andExpect(jsonPath("$.description").value("Roteiro de dez dias entre Lisboa e Porto"))
                .andExpect(jsonPath("$.country.code").value("PT"))
                .andExpect(jsonPath("$.country.name").value("Portugal"))
                .andExpect(jsonPath("$.destinations[0]").value("Lisboa"))
                .andExpect(jsonPath("$.destinations[1]").value("Porto"))
                .andExpect(jsonPath("$.startDate").value(today.plusDays(30).toString()))
                .andExpect(jsonPath("$.endDate").value(today.plusDays(40).toString()))
                .andExpect(jsonPath("$.status").value("future"))
                .andExpect(jsonPath("$.profile.travelerCount").doesNotExist())
                .andExpect(jsonPath("$.profile.tripInterests").isArray())
                .andExpect(jsonPath("$.profile.tripInterests").isEmpty())
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(jsonPath("$.updatedAt").isNotEmpty())
                .andReturn();
        String tripId = idOf(created);
        assertThat(created.getResponse().getHeader(HttpHeaders.LOCATION)).endsWith("/trips/" + tripId);

        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(tripId))
                .andExpect(jsonPath("$.name").value("Férias em Portugal"))
                .andExpect(jsonPath("$.status").value("future"));

        mockMvc.perform(get("/trips/" + tripId)
                        .param("today", today.plusDays(35).toString())
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("active"));

        Map<String, Object> update = tripBody("Escapada na Espanha", today.minusDays(1), today.plusDays(1));
        update.put("country", Map.of("code", "ES", "name", "Espanha"));
        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(update)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(tripId))
                .andExpect(jsonPath("$.name").value("Escapada na Espanha"))
                .andExpect(jsonPath("$.description").doesNotExist())
                .andExpect(jsonPath("$.destinations").isEmpty())
                .andExpect(jsonPath("$.country.code").value("ES"))
                .andExpect(jsonPath("$.status").value("active"));

        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Escapada na Espanha"))
                .andExpect(jsonPath("$.startDate").value(today.minusDays(1).toString()));

        mockMvc.perform(delete("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(delete("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
    }

    @Test
    void addingIncreasesTotalAndIdentifyingConsumesAnUnnamedSlot() throws Exception {
        String owner = bearerForNewUser();
        String stranger = bearerForNewUser();
        LocalDate day = LocalDate.now(APP_ZONE).plusDays(20);
        var body = tripBody("Viagem com viajantes", day, day);
        body.put("profile", Map.of("travelerCount", 3));
        body.put("travelers", List.of(Map.of("name", "  Vó  ", "ageGroup", "older_adult", "notes", "Pausas")));
        String tripId = idOf(mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.profile.travelerCount").value(4))
                .andExpect(jsonPath("$.profile.namedTravelerCount").value(1))
                .andExpect(jsonPath("$.profile.manualTravelerCount").value(3))
                .andReturn());

        String tripPath = "/trips/" + tripId;
        String rosterPath = tripPath + "/travelers";
        var roster = mockMvc.perform(get(rosterPath).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].name").value("Vó"))
                .andExpect(jsonPath("$.items[0].ageGroup").value("older_adult"))
                .andExpect(jsonPath("$.items[0].notes").value("Pausas"))
                .andReturn();
        String first = objectMapper.readTree(roster.getResponse().getContentAsByteArray()).get("items").get(0).get("id").asString();
        String second = idOf(mockMvc.perform(post(rosterPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Marina\",\"alreadyCounted\":true}"))
                .andExpect(status().isCreated()).andReturn());
        mockMvc.perform(put(rosterPath + "/" + second)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Mari\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Mari"));
        mockMvc.perform(get(rosterPath).header(HttpHeaders.AUTHORIZATION, stranger))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(delete(rosterPath + "/" + first).header(HttpHeaders.AUTHORIZATION, stranger))
                .andExpect(status().isNotFound());

        body.remove("travelers");
        body.put("profile", Map.of("travelerCount", 8));
        mockMvc.perform(put(tripPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.travelerCount").value(4))
                .andExpect(jsonPath("$.profile.manualTravelerCount").value(2));

        body.put("profile", Map.of("manualTravelerCount", 1));
        mockMvc.perform(put(tripPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.travelerCount").value(3))
                .andExpect(jsonPath("$.profile.manualTravelerCount").value(1));

        String third = idOf(mockMvc.perform(post(rosterPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"João\"}"))
                .andExpect(status().isCreated())
                .andReturn());
        mockMvc.perform(get(tripPath).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.travelerCount").value(4));
        mockMvc.perform(delete(rosterPath + "/" + third).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete(rosterPath + "/" + first).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete(rosterPath + "/" + second).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());
        mockMvc.perform(get(tripPath).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.travelerCount").value(1))
                .andExpect(jsonPath("$.profile.namedTravelerCount").value(0));
    }

    @Test
    void createAcceptsSameDayTripWithOnlyRequiredFields() throws Exception {
        String auth = bearerForNewUser();
        LocalDate day = LocalDate.of(2030, 5, 1);

        mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tripBody("Bate-volta", day, day))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.description").doesNotExist())
                .andExpect(jsonPath("$.destinations").isArray())
                .andExpect(jsonPath("$.destinations").isEmpty())
                .andExpect(jsonPath("$.startDate").value("2030-05-01"))
                .andExpect(jsonPath("$.endDate").value("2030-05-01"));
    }

    @Test
    void createRejectsInvalidPayloadsWithValidationError() throws Exception {
        String auth = bearerForNewUser();
        LocalDate start = LocalDate.of(2030, 5, 1);
        LocalDate end = LocalDate.of(2030, 5, 10);

        List<Map<String, Object>> invalidBodies = List.of(
                tripBody("ab", start, end),
                tripBody("  ab  ", start, end),
                tripBody("a".repeat(101), start, end),
                with(tripBody("Férias", start, end), "description", "curta"),
                with(tripBody("Férias", start, end), "description", "d".repeat(1001)),
                with(tripBody("Férias", start, end), "country", Map.of("code", "pt", "name", "Portugal")),
                with(tripBody("Férias", start, end), "country", Map.of("code", "ZZ", "name", "Nowhere")),
                with(tripBody("Férias", start, end), "country", Map.of("code", "PT", "name", " ")),
                with(tripBody("Férias", start, end), "country", null),
                with(tripBody("Férias", start, end), "destinations", Collections.nCopies(21, "Lisboa")),
                with(tripBody("Férias", start, end), "destinations", List.of("Lisboa", " ")),
                with(tripBody("Férias", start, end), "destinations", List.of("x".repeat(101))),
                tripBody("Férias", end, start),
                with(tripBody("Férias", start, end), "startDate", null),
                with(tripBody("Férias", start, end), "endDate", null));

        for (Map<String, Object> body : invalidBodies) {
            mockMvc.perform(post("/trips")
                            .header(HttpHeaders.AUTHORIZATION, auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(body)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error").value("Bad Request"))
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                    .andExpect(jsonPath("$.message").isNotEmpty());
        }

        mockMvc.perform(get("/trips").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));

        // Ensure PUT also enforces the validation rules
        String tripId = createTrip(auth, "Viagem Valida", start, end);
        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tripBody("Férias", end, start))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void malformedPayloadsAndParametersReturnInvalidRequest() throws Exception {
        String auth = bearerForNewUser();

        mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        Map<String, Object> badDate = tripBody("Férias", LocalDate.of(2030, 5, 1), LocalDate.of(2030, 5, 2));
        badDate.put("startDate", "2030-02-30");
        mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badDate)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        mockMvc.perform(get("/trips").param("filter", "soon").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mockMvc.perform(get("/trips").param("today", "15/03/2030").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mockMvc.perform(get("/trips").param("page", "abc").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mockMvc.perform(get("/trips/not-a-uuid").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void listFiltersByDerivedStatusSortsAndPaginates() throws Exception {
        String auth = bearerForNewUser();
        LocalDate today = LocalDate.now(APP_ZONE);
        String oldPast = createTrip(auth, "Viagem antiga", today.minusDays(60), today.minusDays(50));
        String past = createTrip(auth, "Viagem passada", today.minusDays(30), today.minusDays(20));
        String active = createTrip(auth, "Viagem ativa", today.minusDays(1), today.plusDays(1));
        String future = createTrip(auth, "Viagem futura", today.plusDays(20), today.plusDays(30));
        String farFuture = createTrip(auth, "Viagem distante", today.plusDays(40), today.plusDays(50));

        mockMvc.perform(get("/trips").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(5))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.items.length()").value(5))
                .andExpect(jsonPath("$.items[0].id").value(oldPast))
                .andExpect(jsonPath("$.items[0].status").value("past"))
                .andExpect(jsonPath("$.items[2].id").value(active))
                .andExpect(jsonPath("$.items[2].status").value("active"))
                .andExpect(jsonPath("$.items[4].id").value(farFuture))
                .andExpect(jsonPath("$.items[4].status").value("future"));

        mockMvc.perform(get("/trips").param("filter", "past").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[0].id").value(past))
                .andExpect(jsonPath("$.items[1].id").value(oldPast));

        mockMvc.perform(get("/trips").param("filter", "active").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(active));

        mockMvc.perform(get("/trips").param("filter", "future").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[0].id").value(future))
                .andExpect(jsonPath("$.items[1].id").value(farFuture));

        mockMvc.perform(get("/trips")
                        .param("filter", "all")
                        .param("page", "1")
                        .param("size", "2")
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(5))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(2))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(active))
                .andExpect(jsonPath("$.items[1].id").value(future));

        mockMvc.perform(get("/trips")
                        .param("page", "-3")
                        .param("size", "500")
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.items.length()").value(5));

        String clientToday = today.plusDays(25).toString();
        mockMvc.perform(get("/trips")
                        .param("filter", "active")
                        .param("today", clientToday)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(future))
                .andExpect(jsonPath("$.items[0].status").value("active"));
        mockMvc.perform(get("/trips")
                        .param("filter", "past")
                        .param("today", clientToday)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3));
    }

    @Test
    void openApiDocumentsTripEndpointsWithBearerSecurity() throws Exception {
        MvcResult result =
                mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn();

        JsonNode doc = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode trips = doc.path("paths").path("/trips");
        JsonNode trip = doc.path("paths").path("/trips/{tripId}");

        for (JsonNode operation : List.of(
                trips.path("get"), trips.path("post"), trip.path("get"), trip.path("put"), trip.path("delete"))) {
            assertThat(operation.isMissingNode()).isFalse();
            assertThat(operation.path("tags").get(0).asString()).isEqualTo("Trips");
            assertThat(operation.path("security").get(0).has("bearerAuth")).isTrue();
        }

        JsonNode schemas = doc.path("components").path("schemas");
        assertThat(schemas.has("TripRequest")).isTrue();
        assertThat(schemas.has("TripResponse")).isTrue();
        assertThat(schemas.has("TripPageResponse")).isTrue();
        assertThat(schemas.has("TripProfileRequest")).isTrue();
        assertThat(schemas.has("TripProfileResponse")).isTrue();
        assertThat(schemas.path("TripResponse").path("properties").path("status").path("enum").toString())
                .contains("past", "active", "future");
    }

    @Test
    void createUpdateAndClearTripProfilePersistsAcrossGetAndList() throws Exception {
        String auth = bearerForNewUser();
        LocalDate start = LocalDate.of(2030, 8, 10);
        LocalDate end = LocalDate.of(2030, 8, 20);

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("travelerCount", 2);
        profile.put("groupComposition", "couple");
        profile.put("budgetTier", "comfort");
        profile.put("pace", "balanced");
        profile.put("tripInterests", List.of(" Gastronomy ", "Culture", "gastronomy"));
        profile.put("groupConstraints", "  Evitar muitas escadas  ");

        Map<String, Object> body = tripBody("Roteiro de Casal", start, end);
        body.put("profile", profile);

        MvcResult created = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.profile.travelerCount").value(2))
                .andExpect(jsonPath("$.profile.groupComposition").value("couple"))
                .andExpect(jsonPath("$.profile.budgetTier").value("comfort"))
                .andExpect(jsonPath("$.profile.pace").value("balanced"))
                .andExpect(jsonPath("$.profile.tripInterests[0]").value("gastronomy"))
                .andExpect(jsonPath("$.profile.tripInterests[1]").value("culture"))
                .andExpect(jsonPath("$.profile.tripInterests.length()").value(2))
                .andExpect(jsonPath("$.profile.groupConstraints").value("Evitar muitas escadas"))
                .andReturn();
        String tripId = idOf(created);

        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.travelerCount").value(2))
                .andExpect(jsonPath("$.profile.groupComposition").value("couple"))
                .andExpect(jsonPath("$.profile.budgetTier").value("comfort"))
                .andExpect(jsonPath("$.profile.pace").value("balanced"))
                .andExpect(jsonPath("$.profile.groupConstraints").value("Evitar muitas escadas"));

        mockMvc.perform(get("/trips").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].profile.travelerCount").value(2))
                .andExpect(jsonPath("$.items[0].profile.budgetTier").value("comfort"));

        Map<String, Object> updatedProfile = new LinkedHashMap<>();
        updatedProfile.put("travelerCount", 4);
        updatedProfile.put("groupComposition", "family_with_kids");
        updatedProfile.put("budgetTier", "moderate");
        updatedProfile.put("pace", "relaxed");
        updatedProfile.put("tripInterests", List.of("family", "beaches"));
        updatedProfile.put("groupConstraints", "Carrinho de bebê");

        Map<String, Object> updateBody = tripBody("Roteiro em Família", start, end);
        updateBody.put("profile", updatedProfile);

        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateBody)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.travelerCount").value(4))
                .andExpect(jsonPath("$.profile.groupComposition").value("family_with_kids"))
                .andExpect(jsonPath("$.profile.budgetTier").value("moderate"))
                .andExpect(jsonPath("$.profile.pace").value("relaxed"))
                .andExpect(jsonPath("$.profile.tripInterests[0]").value("family"))
                .andExpect(jsonPath("$.profile.tripInterests[1]").value("beaches"))
                .andExpect(jsonPath("$.profile.groupConstraints").value("Carrinho de bebê"));

        // Sending null or empty profile on PUT clears all optional trip profile fields
        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                with(tripBody("Roteiro em Família", start, end), "profile", null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.travelerCount").doesNotExist())
                .andExpect(jsonPath("$.profile.groupComposition").doesNotExist())
                .andExpect(jsonPath("$.profile.budgetTier").doesNotExist())
                .andExpect(jsonPath("$.profile.pace").doesNotExist())
                .andExpect(jsonPath("$.profile.tripInterests").isEmpty())
                .andExpect(jsonPath("$.profile.groupConstraints").doesNotExist());

        mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                with(tripBody("Perfil Vazio", start, end), "profile", Map.of()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.profile.travelerCount").doesNotExist())
                .andExpect(jsonPath("$.profile.tripInterests").isEmpty());
    }

    @Test
    void rejectsInvalidTripProfileValuesWithValidationError() throws Exception {
        String auth = bearerForNewUser();
        LocalDate start = LocalDate.of(2030, 8, 10);
        LocalDate end = LocalDate.of(2030, 8, 20);

        List<String> tooManyInterests = java.util.stream.IntStream.rangeClosed(1, 21)
                .mapToObj(i -> "tag-" + i)
                .toList();
        List<Map<String, Object>> invalidProfiles = List.of(
                Map.of("travelerCount", 0),
                Map.of("travelerCount", 100),
                Map.of("groupComposition", "invalid_group"),
                Map.of("budgetTier", "billionaire"),
                Map.of("pace", "sprint"),
                Map.of("groupConstraints", "x".repeat(501)),
                Map.of("tripInterests", List.of("x".repeat(51))),
                Map.of("tripInterests", tooManyInterests));

        for (Map<String, Object> invalidProfile : invalidProfiles) {
            Map<String, Object> body = with(tripBody("Viagem", start, end), "profile", invalidProfile);
            mockMvc.perform(post("/trips")
                            .header(HttpHeaders.AUTHORIZATION, auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(body)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
    }

    private String createTrip(String auth, String name, LocalDate start, LocalDate end) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tripBody(name, start, end))))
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
        AuthUser user = authUserRepository.upsertByGoogleIdentity(
                new GoogleIdentity("trips-sub-" + suffix, "trips-" + suffix + "@example.com", "Viajante", null));
        return "Bearer " + sessionTokenService.issue(user).accessToken();
    }

    private static Map<String, Object> tripBody(String name, LocalDate start, LocalDate end) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", name);
        body.put("country", Map.of("code", "PT", "name", "Portugal"));
        body.put("startDate", start.toString());
        body.put("endDate", end.toString());
        return body;
    }

    private static Map<String, Object> with(Map<String, Object> body, String key, Object value) {
        body.put(key, value);
        return body;
    }
}
