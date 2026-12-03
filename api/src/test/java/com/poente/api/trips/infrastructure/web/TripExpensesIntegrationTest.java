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
import java.time.LocalDate;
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
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TripExpensesIntegrationTest {

    private static final LocalDate TRIP_START = LocalDate.of(2027, 7, 17);
    private static final LocalDate TRIP_END = LocalDate.of(2027, 7, 21);

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private AuthUserRepository authUserRepository;
    @Autowired private SessionTokenService sessionTokenService;

    @Test
    void crudUpdatesUnifiedBudgetAndEnforcesOwnershipIsolation() throws Exception {
        String owner = bearerForNewUser();
        String outsider = bearerForNewUser();
        String tripId = createTrip(owner, "BRL", 3);
        String expensesPath = "/trips/" + tripId + "/expenses";

        // Add one activity cost and one general expense; verify unified budget total and average.
        mockMvc.perform(post("/trips/" + tripId + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "type", "leisure",
                                "title", "Quitandinha",
                                "startDate", TRIP_START.toString(),
                                "endDate", TRIP_START.toString(),
                                "cost", Map.of("amount", "60.00", "currency", "BRL")))))
                .andExpect(status().isCreated());

        MvcResult created = mockMvc.perform(post(expensesPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Combustível e pedágios",
                                "category", "transportation",
                                "cost", Map.of("amount", "640.00", "currency", "BRL"),
                                "notes", "Onix 1.0 ida e volta"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Combustível e pedágios"))
                .andExpect(jsonPath("$.category").value("transportation"))
                .andExpect(jsonPath("$.costAmount").value("640"))
                .andExpect(jsonPath("$.notes").value("Onix 1.0 ida e volta"))
                .andReturn();
        String expenseId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asString();

        mockMvc.perform(get(expensesPath).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(expenseId));

        mockMvc.perform(get("/trips/" + tripId + "/itinerary").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.budget.total").value("700.00"))
                .andExpect(jsonPath("$.budget.averagePerTraveler").value("233.33"))
                .andExpect(jsonPath("$.expenses[0].id").value(expenseId));

        // Cross-user isolation: outsider cannot list, create, update or delete.
        mockMvc.perform(get(expensesPath).header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(post(expensesPath)
                        .header(HttpHeaders.AUTHORIZATION, outsider)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Intruso",
                                "category", "other",
                                "cost", Map.of("amount", "10", "currency", "BRL")))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(put(expensesPath + "/" + expenseId)
                        .header(HttpHeaders.AUTHORIZATION, outsider)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Alterado",
                                "category", "other",
                                "cost", Map.of("amount", "10", "currency", "BRL")))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mockMvc.perform(delete(expensesPath + "/" + expenseId).header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        // Owner updates and then deletes the expense.
        mockMvc.perform(put(expensesPath + "/" + expenseId)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Alimentação avulsa",
                                "category", "food",
                                "cost", Map.of("amount", "540.00", "currency", "BRL")))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Alimentação avulsa"))
                .andExpect(jsonPath("$.category").value("food"))
                .andExpect(jsonPath("$.costAmount").value("540"))
                .andExpect(jsonPath("$.notes").doesNotExist());

        mockMvc.perform(get("/trips/" + tripId + "/itinerary").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(jsonPath("$.budget.total").value("600.00"))
                .andExpect(jsonPath("$.budget.averagePerTraveler").value("200.00"));

        mockMvc.perform(delete(expensesPath + "/" + expenseId).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete(expensesPath + "/" + expenseId).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXPENSE_NOT_FOUND"));
    }

    @Test
    void locksTripCurrencyWhileExpensesExistAndRejectsInvalidPayloads() throws Exception {
        String owner = bearerForNewUser();
        String tripId = createTrip(owner, "BRL", 1);
        String tripPath = "/trips/" + tripId;
        String expensesPath = tripPath + "/expenses";

        for (Object invalidAmount : List.of("-1", "10.001", "1234567890123", 10)) {
            mockMvc.perform(post(expensesPath)
                            .header(HttpHeaders.AUTHORIZATION, owner)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "title", "Seguro",
                                    "category", "other",
                                    "cost", Map.of("amount", invalidAmount, "currency", "BRL")))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }

        mockMvc.perform(post(expensesPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Seguro",
                                "category", "invalid",
                                "cost", Map.of("amount", "50.00", "currency", "BRL")))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(post(expensesPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Seguro viagem",
                                "category", "other",
                                "cost", Map.of("amount", "100.00", "currency", "EUR")))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACTIVITY_COST_CURRENCY_MISMATCH"));

        MvcResult created = mockMvc.perform(post(expensesPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Seguro viagem",
                                "category", "other",
                                "cost", Map.of("amount", "0", "currency", "BRL")))))
                .andExpect(status().isCreated())
                .andReturn();
        String expenseId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asString();

        var tripUpdate = tripBody("Viagem com despesa", "EUR", 1);
        mockMvc.perform(put(tripPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tripUpdate)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TRIP_CURRENCY_LOCKED"));

        mockMvc.perform(delete(expensesPath + "/" + expenseId).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());

        mockMvc.perform(put(tripPath)
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tripUpdate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultCurrency").value("EUR"));
    }

    private String createTrip(String auth, String currency, int travelers) throws Exception {
        MvcResult result = mockMvc.perform(post("/trips")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(tripBody("Petrópolis", currency, travelers))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asString();
    }

    private static Map<String, Object> tripBody(String name, String currency, int travelers) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", name);
        body.put("country", Map.of("code", "BR", "name", "Brasil"));
        body.put("startDate", TRIP_START.toString());
        body.put("endDate", TRIP_END.toString());
        body.put("defaultCurrency", currency);
        body.put("profile", Map.of("travelerCount", travelers));
        return body;
    }

    private String bearerForNewUser() {
        String suffix = UUID.randomUUID().toString();
        AuthUser user = authUserRepository.upsertByGoogleIdentity(new GoogleIdentity(
                "expenses-sub-" + suffix, "expenses-" + suffix + "@example.com", "Viajante", null));
        return "Bearer " + sessionTokenService.issue(user).accessToken();
    }
}
