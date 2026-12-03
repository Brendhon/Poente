package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
import com.poente.api.trips.domain.port.ActivityRepository;
import jakarta.persistence.EntityManager;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ActivityMoveIntegrationTest {
    private static final String SOURCE = "2030-06-02";
    private static final String DESTINATION = "2030-06-03";

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private AuthUserRepository users;
    @Autowired private SessionTokenService tokens;
    @Autowired private EntityManager entityManager;
    @MockitoSpyBean private ActivityRepository activities;

    @Test
    void previewsConflictsAndMovesOnlyTheConfirmedSubsetWithoutChangingTimes() throws Exception {
        var trip = createTrip();
        String lookout = activity(trip, "Mirante", "leisure", SOURCE, SOURCE, "10:00", "11:00");
        String beach = field(jsonPost(trip.auth(), trip.path() + "/activities", Map.of(
                "title", "Praia", "type", "leisure", "startDate", SOURCE, "endDate", SOURCE,
                "cost", Map.of("amount", "75.30", "currency", "BRL"))).andExpect(status().isCreated()), "id");
        String lunch = activity(trip, "Almoço", "food", DESTINATION, DESTINATION, "10:30", "12:00");
        String adjacent = activity(trip, "Museu", "leisure", SOURCE, SOURCE, "09:00", "10:00");

        var selection = selection(lookout, beach, adjacent);
        String preview = field(jsonPost(trip.auth(), trip.movePath() + "/preview", selection)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.destinationDay.untimedItems[0].id").value(beach))
                .andExpect(jsonPath("$.destinationDay.timedItems[0].hasTimeConflict").value(false))
                .andExpect(jsonPath("$.destinationDay.timedItems[1].conflictingActivityIds[0]").value(lunch)), "previewToken");
        confirm(trip, selection, preview, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACTIVITY_MOVE_OVERLAPS_NOT_ACCEPTED"));
        assertDate(trip, beach, SOURCE);

        var subset = selection(beach);
        confirm(trip, subset, preview(trip, subset), false)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(beach))
                .andExpect(jsonPath("$[0].startDate").value(DESTINATION))
                .andExpect(jsonPath("$[0].endDate").value(DESTINATION))
                .andExpect(jsonPath("$[0].costAmount").value("75.3"))
                .andExpect(jsonPath("$[0].startTime").doesNotExist())
                .andExpect(jsonPath("$[0].endTime").doesNotExist());
        assertDate(trip, lookout, SOURCE);
        assertDate(trip, adjacent, SOURCE);
    }

    @Test
    void stalePreviewCannotApproveNewConflictsButCurrentPreviewCanBeAccepted() throws Exception {
        var trip = createTrip();
        String first = activity(trip, "Passeio", "leisure", SOURCE, SOURCE, "09:00", "11:00");
        String second = activity(trip, "Café", "food", SOURCE, SOURCE, "10:30", "12:00");
        var selection = selection(first, second);
        String previous = field(jsonPost(trip.auth(), trip.movePath() + "/preview", selection)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.destinationDay.timedItems[0].conflictingActivityIds[0]").value(second)), "previewToken");
        activity(trip, "Mercado", "leisure", DESTINATION, DESTINATION, "10:00", "11:00");

        confirm(trip, selection, previous, true).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ACTIVITY_MOVE_PREVIEW_STALE"));
        assertDate(trip, first, SOURCE);
        assertDate(trip, second, SOURCE);

        confirm(trip, selection(second, first), preview(trip, selection), true)
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        detail(trip, first)
                .andExpect(jsonPath("$.startDate").value(DESTINATION))
                .andExpect(jsonPath("$.startTime").value("09:00"))
                .andExpect(jsonPath("$.endTime").value("11:00"));
        assertDate(trip, second, DESTINATION);
    }

    @Test
    void rejectsIneligibleActivitiesAndInvalidSelections() throws Exception {
        var trip = createTrip();
        String hotel = activity(trip, "Hotel", "accommodation", SOURCE, SOURCE, null, null);
        String multiDay = activity(trip, "Trilha", "leisure", SOURCE, DESTINATION, null, null);
        String wrongDay = activity(trip, "Museu", "leisure", DESTINATION, DESTINATION, null, null);
        String eligible = activity(trip, "Praia", "leisure", SOURCE, SOURCE, null, null);
        for (var invalid : List.of(
                selection(), selection(hotel), selection(multiDay), selection(wrongDay), selection(eligible, eligible),
                Map.<String, Object>of("sourceDate", SOURCE, "destinationDate", SOURCE, "activityIds", List.of(eligible)),
                Map.<String, Object>of("sourceDate", SOURCE, "destinationDate", "2030-07-01", "activityIds", List.of(eligible)))) {
            jsonPost(trip.auth(), trip.movePath() + "/preview", invalid)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
        assertDate(trip, eligible, SOURCE);
    }

    @Test
    void bothRoutesRequireAnAuthenticatedOwner() throws Exception {
        var trip = createTrip();
        var outsider = createTrip();
        String beach = activity(trip, "Praia", "leisure", SOURCE, SOURCE, null, null);
        var selection = selection(beach);
        var confirmation = confirmation(selection, preview(trip, selection), false);

        jsonPost(null, trip.movePath() + "/preview", selection).andExpect(status().isUnauthorized());
        jsonPost(null, trip.movePath(), confirmation).andExpect(status().isUnauthorized());
        jsonPost(outsider.auth(), trip.movePath() + "/preview", selection)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        jsonPost(outsider.auth(), trip.movePath(), confirmation)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        jsonPost(outsider.auth(), outsider.movePath() + "/preview", selection)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ACTIVITY_NOT_FOUND"));
        assertDate(trip, beach, SOURCE);
    }

    @Test
    void rollsBackTheFirstWriteWhenTheSecondFails() throws Exception {
        var trip = createTrip();
        String first = activity(trip, "Café", "food", SOURCE, SOURCE, null, null);
        String second = activity(trip, "Museu", "leisure", SOURCE, SOURCE, null, null);
        var selection = selection(first, second);
        String preview = preview(trip, selection);
        var attempts = new AtomicInteger();
        doAnswer(invocation -> {
                    if (attempts.incrementAndGet() == 2) {
                        throw new IllegalStateException("Second write failed");
                    }
                    Object saved = invocation.callRealMethod();
                    entityManager.flush();
                    return saved;
                })
                .when(activities).save(any());

        assertThatThrownBy(() -> confirm(trip, selection, preview, false))
                .hasRootCauseMessage("Second write failed");
        assertThat(attempts.get()).isEqualTo(2);
        assertDate(trip, first, SOURCE);
        assertDate(trip, second, SOURCE);
    }

    private record OwnedTrip(String auth, String path) {
        String movePath() {
            return path + "/activities/move";
        }
    }

    private static Map<String, Object> selection(String... ids) {
        return Map.of("sourceDate", SOURCE, "destinationDate", DESTINATION, "activityIds", List.of(ids));
    }

    private static Map<String, Object> confirmation(Map<String, Object> selection, String token, boolean accepts) {
        var body = new HashMap<>(selection);
        body.put("previewToken", token);
        body.put("acceptOverlaps", accepts);
        return body;
    }

    private ResultActions jsonPost(String auth, String path, Map<String, Object> body) throws Exception {
        var request = post(path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        if (auth != null) {
            request.header(HttpHeaders.AUTHORIZATION, auth);
        }
        return mvc.perform(request);
    }

    private String preview(OwnedTrip trip, Map<String, Object> selection) throws Exception {
        return field(jsonPost(trip.auth(), trip.movePath() + "/preview", selection).andExpect(status().isOk()), "previewToken");
    }

    private ResultActions confirm(OwnedTrip trip, Map<String, Object> selection, String token, boolean accepts) throws Exception {
        return jsonPost(trip.auth(), trip.movePath(), confirmation(selection, token, accepts));
    }

    private ResultActions detail(OwnedTrip trip, String activity) throws Exception {
        return mvc.perform(get(trip.path() + "/activities/" + activity)
                .header(HttpHeaders.AUTHORIZATION, trip.auth())).andExpect(status().isOk());
    }

    private void assertDate(OwnedTrip trip, String activity, String date) throws Exception {
        detail(trip, activity).andExpect(jsonPath("$.startDate").value(date))
                .andExpect(jsonPath("$.endDate").value(date));
    }

    private String field(ResultActions response, String property) throws Exception {
        return json.readTree(response.andReturn().getResponse().getContentAsString()).get(property).asString();
    }

    private OwnedTrip createTrip() throws Exception {
        String id = UUID.randomUUID().toString();
        var user = users.upsertByGoogleIdentity(new GoogleIdentity(id, id + "@example.com", "Viajante", null));
        String auth = "Bearer " + tokens.issue(user).accessToken();
        var body = Map.<String, Object>of("name", "Viagem " + id, "country", Map.of("code", "PT", "name", "Portugal"),
                "startDate", "2030-06-01", "endDate", "2030-06-10");
        return new OwnedTrip(auth, "/trips/" + field(jsonPost(auth, "/trips", body).andExpect(status().isCreated()), "id"));
    }

    private String activity(OwnedTrip trip, String title, String type, String start, String end,
            String startTime, String endTime) throws Exception {
        var body = new HashMap<String, Object>(Map.of("title", title, "type", type, "startDate", start, "endDate", end));
        body.put("startTime", startTime);
        body.put("endTime", endTime);
        return field(jsonPost(trip.auth(), trip.path() + "/activities", body).andExpect(status().isCreated()), "id");
    }
}
