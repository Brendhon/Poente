package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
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
class TripActivitiesIntegrationTest {

    private static final LocalDate TRIP_START = LocalDate.of(2027, 6, 10);
    private static final LocalDate TRIP_END = LocalDate.of(2027, 6, 12);

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuthUserRepository authUserRepository;

    @Autowired
    private SessionTokenService sessionTokenService;

    @Test
    void recordsEditsAndClearsCostsWithoutReinterpretingTheCurrency() throws Exception {
        String owner = bearerForNewUser();
        String outsider = bearerForNewUser();
        String tripId = createTrip(owner, TRIP_START, TRIP_END);
        String path = "/trips/" + tripId;
        var trip = tripBody("Orçamento", TRIP_START, TRIP_END);
        mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(jsonPath("$.defaultCurrency").value("BRL"));
        trip.put("defaultCurrency", "EUR");
        trip.put("profile", Map.of("travelerCount", 2));
        mockMvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(trip)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.defaultCurrency").value("EUR"));
        var activity = with(activityBody("accommodation", "Hotel", TRIP_START, TRIP_END),
                "cost", Map.of("amount", "100.01", "currency", "EUR"));
        String hotel = path + "/activities/" + createActivity(owner, tripId, activity);
        createActivity(owner, tripId, activityBody("other", "Sem valor", TRIP_START, TRIP_START));
        mockMvc.perform(get(path + "/itinerary").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.budget.currency").value("EUR"))
                .andExpect(jsonPath("$.budget.total").value("100.01"))
                .andExpect(jsonPath("$.budget.averagePerTraveler").value("50.01"));
        mockMvc.perform(get(path + "/itinerary").header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.budget").doesNotExist());
        mockMvc.perform(put(hotel).header(HttpHeaders.AUTHORIZATION, outsider)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(activity)))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch(hotel + "/status").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(Map.of("status", "booked"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.costAmount").value("100.01"));

        activity.remove("cost");
        mockMvc.perform(put(hotel).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(activity)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.costAmount").value("100.01"));
        for (Object invalid : List.of("-1", "3.001", "1234567890123", 10)) {
            activity.put("cost", Map.of("amount", invalid, "currency", "EUR"));
            mockMvc.perform(put(hotel).header(HttpHeaders.AUTHORIZATION, owner)
                            .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(activity)))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
        activity.put("cost", Map.of("amount", "0", "currency", "EUR"));
        mockMvc.perform(put(hotel).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(activity)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.costAmount").value("0"));
        trip.put("defaultCurrency", "JPY");
        mockMvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(trip)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TRIP_CURRENCY_LOCKED"));
        activity.put("cost", with(new LinkedHashMap<>(Map.of("currency", "EUR")), "amount", null));
        mockMvc.perform(put(hotel).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(activity)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.costAmount").doesNotExist());
        mockMvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(trip)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.defaultCurrency").value("JPY"));
        mockMvc.perform(put(hotel).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(activity)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACTIVITY_COST_CURRENCY_MISMATCH"));
        mockMvc.perform(get(path + "/itinerary").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(jsonPath("$.budget.total").value("0"))
                .andExpect(jsonPath("$.budget.averagePerTraveler").value("0"));
    }

    @Test
    void exposesCanEnrichPlaceAndEnrichEndpoint() throws Exception {
        String owner = bearerForNewUser();
        String tripId = createTrip(owner, TRIP_START, TRIP_END);
        String foodId = createActivity(owner, tripId, activityBody("food", "Almoço", TRIP_START, TRIP_START));
        String otherId = createActivity(owner, tripId, activityBody("other", "Compras", TRIP_START, TRIP_START));

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + foodId)
                        .header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canEnrichPlace").value(true));

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + otherId)
                        .header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canEnrichPlace").value(false));

        // Generic title marks the lookup as attempted without needing an external Google Places call.
        mockMvc.perform(post("/trips/" + tripId + "/activities/" + foodId + "/enrich-place")
                        .header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canEnrichPlace").value(false));
    }

    @Test
    void exposesTheCurrencyScaleAndUsesNamedAndUnnamedTravelersForTheAverage() throws Exception {
        String auth = bearerForNewUser();
        var tripBody = tripBody("Grupo no Iraque", TRIP_START, TRIP_END);
        tripBody.put("defaultCurrency", "IQD");
        tripBody.put("profile", Map.of("travelerCount", 2));
        tripBody.put("travelers", List.of(Map.of("name", "Ana")));
        String tripId = idOf(mockMvc.perform(post("/trips").header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(tripBody)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.currencyFractionDigits").value(3)).andReturn());
        createActivity(auth, tripId, with(activityBody("other", "Custo", TRIP_START, TRIP_START),
                "cost", Map.of("amount", "10.123", "currency", "IQD")));
        mockMvc.perform(get("/trips/" + tripId + "/itinerary").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(jsonPath("$.budget.total").value("10.123"))
                .andExpect(jsonPath("$.budget.averagePerTraveler").value("3.374"));
    }

    @Test
    void changingCurrencyAndRecordingACostCannotBothSucceed() throws Exception {
        String auth = bearerForNewUser();
        String path = "/trips/" + createTrip(auth, TRIP_START, TRIP_END);
        var currency = with(tripBody("Corrida de moeda", TRIP_START, TRIP_END), "defaultCurrency", "EUR");
        var cost = with(activityBody("other", "Custo concorrente", TRIP_START, TRIP_START),
                "cost", Map.of("amount", "10", "currency", "BRL"));
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var start = new CountDownLatch(1);
            var change = executor.submit(() -> {
                start.await();
                return mockMvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(currency)))
                        .andReturn().getResponse().getStatus();
            });
            var write = executor.submit(() -> {
                start.await();
                return mockMvc.perform(post(path + "/activities").header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(cost)))
                        .andReturn().getResponse().getStatus();
            });
            start.countDown();
            assertThat(List.of(change.get(), write.get())).isIn(List.of(200, 409), List.of(409, 201));
        }
    }

    @Test
    void updatesStatusInIsolationAndPreservesItDuringLegacyEdits() throws Exception {
        String owner = bearerForNewUser();
        String outsider = bearerForNewUser();
        String tripId = createTrip(owner, TRIP_START, TRIP_END);
        var body = activityBody("leisure", "Buggy", TRIP_START, TRIP_START);
        String path = "/trips/" + tripId + "/activities";
        String activityId = idOf(mockMvc.perform(post(path)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("idea"))
                .andReturn());
        String activityPath = path + "/" + activityId;
        mockMvc.perform(patch(activityPath + "/status")
                        .header(HttpHeaders.AUTHORIZATION, outsider)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"booked\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch(activityPath + "/status")
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"booked\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("booked"))
                .andExpect(jsonPath("$.title").value("Buggy"));
        body.put("title", "Passeio de buggy");
        mockMvc.perform(put(activityPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Passeio de buggy"))
                .andExpect(jsonPath("$.status").value("booked"));
        mockMvc.perform(patch(activityPath + "/status")
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"cancelled\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void createFetchUpdateDeleteActivityWithPlaceSnapshotAndAllCategories() throws Exception {
        String auth = bearerForNewUser();
        String tripId = createTrip(auth, TRIP_START, TRIP_END);

        Map<String, Object> place = new LinkedHashMap<>();
        place.put("placeId", "ChIJgZT1kQG1j4AR81kSkH72WQA");
        place.put("displayName", "Museu Nacional do Prado");
        place.put("formattedAddress", "C. de Ruiz de Alarcón, 23, Madrid");
        place.put("latitude", 40.4137818);
        place.put("longitude", -3.6921271);
        place.put("primaryType", "museum");
        place.put("types", List.of("museum", "tourist_attraction"));
        place.put("rating", 4.8);
        place.put("userRatingCount", 112400);
        place.put("weekdayDescriptions", List.of("segunda-feira: 10:00 – 20:00"));
        place.put("priceLevel", "PRICE_LEVEL_MODERATE");
        place.put("priceRange", Map.of("startPrice", Map.of("currencyCode", "EUR", "amount", 15)));
        place.put("websiteUri", "https://www.museodelprado.es");
        place.put("internationalPhoneNumber", "+34 913 30 28 00");
        place.put("googleMapsUri", "https://maps.google.com/?cid=12345");

        Map<String, Object> createBody = activityBody("leisure", "  Museu do Prado  ", TRIP_START, TRIP_START);
        createBody.put("subType", "museum");
        createBody.put("place", place);
        createBody.put("startTime", "10:00");
        createBody.put("endTime", "12:30");
        createBody.put("notes", "  Levar documento  ");

        MvcResult created = mockMvc.perform(post("/trips/" + tripId + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createBody)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.tripId").value(tripId))
                .andExpect(jsonPath("$.type").value("leisure"))
                .andExpect(jsonPath("$.subType").value("museum"))
                .andExpect(jsonPath("$.title").value("Museu do Prado"))
                .andExpect(jsonPath("$.place.placeId").value("ChIJgZT1kQG1j4AR81kSkH72WQA"))
                .andExpect(jsonPath("$.place.priceRange.startPrice.currencyCode").value("EUR"))
                .andExpect(jsonPath("$.place.priceRange.startPrice.amount").value(15))
                .andExpect(jsonPath("$.startTime").value("10:00"))
                .andExpect(jsonPath("$.endTime").value("12:30"))
                .andExpect(jsonPath("$.notes").value("Levar documento"))
                .andReturn();
        String activityId = idOf(created);
        assertThat(created.getResponse().getHeader(HttpHeaders.LOCATION))
                .endsWith("/trips/" + tripId + "/activities/" + activityId);

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + activityId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Museu do Prado"))
                .andExpect(jsonPath("$.place.displayName").value("Museu Nacional do Prado"));

        Map<String, Object> updateBody = activityBody("food", "Jantar", TRIP_START.plusDays(1), TRIP_START.plusDays(1));
        updateBody.put("subType", "restaurant");
        updateBody.put("startTime", "20:00");
        mockMvc.perform(put("/trips/" + tripId + "/activities/" + activityId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateBody)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("food"))
                .andExpect(jsonPath("$.subType").value("restaurant"))
                .andExpect(jsonPath("$.place").doesNotExist())
                .andExpect(jsonPath("$.startTime").value("20:00"))
                .andExpect(jsonPath("$.endTime").doesNotExist());

        // Exercise remaining categories: accommodation, transportation, other
        createActivity(auth, tripId, activityBody("accommodation", "Hotel", TRIP_START, TRIP_END));
        createActivity(auth, tripId, activityBody("transportation", "Voo noturno", TRIP_START, TRIP_START.plusDays(1)));
        createActivity(auth, tripId, activityBody("other", "Farmácia", TRIP_END, TRIP_END));

        mockMvc.perform(delete("/trips/" + tripId + "/activities/" + activityId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + activityId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACTIVITY_NOT_FOUND"));
    }

    @Test
    void rejectsInvalidPayloadsAndOutOfBoundsDates() throws Exception {
        String auth = bearerForNewUser();
        String tripId = createTrip(auth, TRIP_START, TRIP_END);

        List<Map<String, Object>> invalidPayloads = List.of(
                activityBody("invalid_type", "Teste", TRIP_START, TRIP_START),
                with(activityBody("food", "Jantar", TRIP_START, TRIP_START), "subType", "hotel"),
                activityBody("leisure", " ", TRIP_START, TRIP_START),
                activityBody("leisure", "Passeio", TRIP_START.minusDays(1), TRIP_START),
                activityBody("leisure", "Passeio", TRIP_START, TRIP_END.plusDays(1)),
                activityBody("leisure", "Passeio", TRIP_END, TRIP_START),
                with(activityBody("leisure", "Passeio", TRIP_START, TRIP_START), "endTime", "12:00"),
                with(
                        with(activityBody("leisure", "Passeio", TRIP_START, TRIP_START), "startTime", "14:00"),
                        "endTime",
                        "14:00"));

        for (Map<String, Object> body : invalidPayloads) {
            mockMvc.perform(post("/trips/" + tripId + "/activities")
                            .header(HttpHeaders.AUTHORIZATION, auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(body)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                    .andExpect(jsonPath("$.details").doesNotHaveJsonPath());
        }

        // PUT also enforces validation & trip date bounds; malformed UUIDs / times return INVALID_REQUEST
        String validActivityId = createActivity(auth, tripId, activityBody("leisure", "Passeio", TRIP_START, TRIP_START));
        mockMvc.perform(put("/trips/" + tripId + "/activities/" + validActivityId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                activityBody("leisure", "Fora", TRIP_START, TRIP_END.plusDays(1)))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.details").doesNotHaveJsonPath());

        mockMvc.perform(get("/trips/" + tripId + "/activities/not-a-uuid")
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        Map<String, Object> badTime = activityBody("leisure", "Hora inválida", TRIP_START, TRIP_START);
        badTime.put("startTime", "25:99");
        mockMvc.perform(post("/trips/" + tripId + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badTime)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void narrowingTripDatesWithActivitiesOutsideRangeReturns409WithAffectedCount() throws Exception {
        String auth = bearerForNewUser();
        String tripId = createTrip(auth, TRIP_START, TRIP_END);

        String day1Act = createActivity(auth, tripId, activityBody("food", "Café Dia 1", TRIP_START, TRIP_START));
        String multiDayAct = createActivity(
                auth, tripId, activityBody("accommodation", "Hotel", TRIP_START, TRIP_END));
        String day3Act = createActivity(auth, tripId, activityBody("other", "Compras Dia 3", TRIP_END, TRIP_END));

        // Expanding trip dates with existing activities succeeds
        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                tripBody("Férias", TRIP_START, TRIP_END.plusDays(1)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.endDate").value(TRIP_END.plusDays(1).toString()));

        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                tripBody("Férias", TRIP_START.plusDays(1), TRIP_START.plusDays(1)))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("Conflict"))
                .andExpect(jsonPath("$.code").value("TRIP_DATES_CONFLICT_WITH_ACTIVITIES"))
                .andExpect(jsonPath("$.details.affectedActivitiesCount").value(3));

        // Original trip dates remain intact
        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(TRIP_START.toString()))
                .andExpect(jsonPath("$.endDate").value(TRIP_END.plusDays(1).toString()));

        // Remove out-of-range activities, then narrowing succeeds; deleting the trip cascades cleanly
        mockMvc.perform(delete("/trips/" + tripId + "/activities/" + day1Act)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/trips/" + tripId + "/activities/" + multiDayAct)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/trips/" + tripId + "/activities/" + day3Act)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());

        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                tripBody("Férias", TRIP_START.plusDays(1), TRIP_START.plusDays(1)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(TRIP_START.plusDays(1).toString()));

        createActivity(auth, tripId, activityBody("leisure", "Cascata", TRIP_START.plusDays(1), TRIP_START.plusDays(1)));
        mockMvc.perform(delete("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());
    }

    @Test
    void shiftActivitiesReschedulesTripAndActivitiesAtomicallyAndRejectsShorteningConflicts() throws Exception {
        String auth = bearerForNewUser();
        String otherAuth = bearerForNewUser();
        String tripId = createTrip(auth, TRIP_START, TRIP_END);

        Map<String, Object> timed = activityBody("leisure", "Museu", TRIP_START, TRIP_START);
        timed.put("startTime", "09:00");
        timed.put("endTime", "11:30");
        timed.put("status", "booked");
        String timedId = createActivity(auth, tripId, timed);
        String multiDayId = createActivity(
                auth, tripId, activityBody("accommodation", "Hotel", TRIP_START, TRIP_END));
        String lastDayId = createActivity(
                auth, tripId, activityBody("food", "Jantar", TRIP_END, TRIP_END));

        // Backward shift (-5 days) preserves duration, times, and status atomically.
        LocalDate backStart = TRIP_START.minusDays(5);
        LocalDate backEnd = TRIP_END.minusDays(5);
        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                with(tripBody("Férias", backStart, backEnd), "shiftActivities", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(backStart.toString()))
                .andExpect(jsonPath("$.endDate").value(backEnd.toString()));

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + timedId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(backStart.toString()))
                .andExpect(jsonPath("$.endDate").value(backStart.toString()))
                .andExpect(jsonPath("$.startTime").value("09:00"))
                .andExpect(jsonPath("$.endTime").value("11:30"))
                .andExpect(jsonPath("$.status").value("booked"));

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + multiDayId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(backStart.toString()))
                .andExpect(jsonPath("$.endDate").value(backEnd.toString()));

        mockMvc.perform(get("/trips/" + tripId + "/activities/" + lastDayId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(backEnd.toString()));

        // Shortening with shiftActivities=true rolls back when shifted activities still fall outside.
        LocalDate shortStart = backStart.plusDays(10);
        LocalDate shortEnd = backStart.plusDays(10);
        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                with(tripBody("Férias", shortStart, shortEnd), "shiftActivities", true))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TRIP_DATES_CONFLICT_WITH_ACTIVITIES"))
                .andExpect(jsonPath("$.details.affectedActivitiesCount").value(2));

        // Neither trip dates nor activity dates changed after rollback.
        mockMvc.perform(get("/trips/" + tripId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(backStart.toString()))
                .andExpect(jsonPath("$.endDate").value(backEnd.toString()));
        mockMvc.perform(get("/trips/" + tripId + "/activities/" + timedId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(backStart.toString()));

        // Forward shift (+7 days) succeeds and isolates ownership from other users.
        LocalDate fwdStart = backStart.plusDays(7);
        LocalDate fwdEnd = backEnd.plusDays(7);
        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, otherAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                with(tripBody("Férias", fwdStart, fwdEnd), "shiftActivities", true))))
                .andExpect(status().isNotFound());

        mockMvc.perform(put("/trips/" + tripId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                with(tripBody("Férias", fwdStart, fwdEnd), "shiftActivities", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(fwdStart.toString()))
                .andExpect(jsonPath("$.endDate").value(fwdEnd.toString()));
        mockMvc.perform(get("/trips/" + tripId + "/activities/" + lastDayId)
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.startDate").value(fwdEnd.toString()));
    }

    @Test
    void itineraryEndpointReturnsBannersUntimedOrderedTimedDurationAndConflicts() throws Exception {
        String auth = bearerForNewUser();
        String tripId = createTrip(auth, TRIP_START, TRIP_END);

        Map<String, Object> hotel = activityBody("accommodation", "Hotel Central", TRIP_START, TRIP_END);
        hotel.put("startTime", "15:00");
        hotel.put("endTime", "11:00");
        String hotelId = createActivity(auth, tripId, hotel);

        String untimedId = createActivity(auth, tripId, activityBody("other", "Chip eSIM", TRIP_START, TRIP_START));

        Map<String, Object> a1 = activityBody("leisure", "Museu", TRIP_START, TRIP_START);
        a1.put("startTime", "09:00");
        a1.put("endTime", "11:30");
        String a1Id = createActivity(auth, tripId, a1);

        Map<String, Object> a2 = activityBody("food", "Almoço", TRIP_START, TRIP_START);
        a2.put("startTime", "11:00");
        a2.put("endTime", "12:30");
        String a2Id = createActivity(auth, tripId, a2);

        mockMvc.perform(get("/trips/" + tripId + "/itinerary").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tripId").value(tripId))
                .andExpect(jsonPath("$.days.length()").value(3))
                .andExpect(jsonPath("$.days[0].dayNumber").value(1))
                .andExpect(jsonPath("$.days[0].dailyDurationMinutes").value(240))
                .andExpect(jsonPath("$.days[0].hasTimeConflicts").value(true))
                .andExpect(jsonPath("$.days[0].banners[0].id").value(hotelId))
                .andExpect(jsonPath("$.days[0].untimedItems[0].id").value(untimedId))
                .andExpect(jsonPath("$.days[0].timedItems[0].activity.id").value(a1Id))
                .andExpect(jsonPath("$.days[0].timedItems[0].hasTimeConflict").value(true))
                .andExpect(jsonPath("$.days[0].timedItems[0].conflictingActivityIds[0]").value(a2Id))
                .andExpect(jsonPath("$.days[0].timedItems[1].activity.id").value(a2Id))
                .andExpect(jsonPath("$.days[0].timedItems[1].hasTimeConflict").value(true))
                .andExpect(jsonPath("$.days[1].banners[0].id").value(hotelId))
                .andExpect(jsonPath("$.days[1].dailyDurationMinutes").value(0))
                .andExpect(jsonPath("$.days[1].hasTimeConflicts").value(false))
                .andExpect(jsonPath("$.days[2].banners[0].id").value(hotelId));
    }

    @Test
    void openApiDocumentsActivityAndItineraryEndpointsWithBearerSecurity() throws Exception {
        MvcResult result =
                mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn();
        JsonNode doc = objectMapper.readTree(result.getResponse().getContentAsString());

        JsonNode activities = doc.path("paths").path("/trips/{tripId}/activities");
        JsonNode activity = doc.path("paths").path("/trips/{tripId}/activities/{activityId}");
        JsonNode enrich = doc.path("paths").path("/trips/{tripId}/activities/{activityId}/enrich-place");
        JsonNode itinerary = doc.path("paths").path("/trips/{tripId}/itinerary");

        for (JsonNode operation : List.of(
                activities.path("post"),
                activity.path("get"),
                activity.path("put"),
                activity.path("delete"),
                enrich.path("post"),
                itinerary.path("get"))) {
            assertThat(operation.isMissingNode()).isFalse();
            assertThat(operation.path("tags").get(0).asString()).isEqualTo("Trips");
            assertThat(operation.path("security").get(0).has("bearerAuth")).isTrue();
        }
    }

    private String createTrip(String auth, LocalDate start, LocalDate end) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tripBody("Férias", start, end))))
                .andExpect(status().isCreated())
                .andReturn();
        return idOf(result);
    }

    private String createActivity(String auth, String tripId, Map<String, Object> body) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips/" + tripId + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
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
                "activities-sub-" + suffix, "activities-" + suffix + "@example.com", "Viajante", null));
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

    private static Map<String, Object> activityBody(
            String type, String title, LocalDate start, LocalDate end) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", type);
        body.put("title", title);
        body.put("startDate", start.toString());
        body.put("endDate", end.toString());
        return body;
    }

    private static Map<String, Object> with(Map<String, Object> body, String key, Object value) {
        body.put(key, value);
        return body;
    }
}
