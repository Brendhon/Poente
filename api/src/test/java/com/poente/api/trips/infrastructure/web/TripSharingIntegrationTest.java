package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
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
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TripSharingIntegrationTest {
    private static final String PUBLIC_PATH = "/shared-itinerary";
    private static final String TOKEN_HEADER = "X-Trip-Share-Token";
    private static final String SHARING_OFF = """
            {"includeCosts":false}
            """;

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AuthUserRepository users;
    @Autowired SessionTokenService tokens;

    @Test
    void onlyTheOwnerCanPreviewReadOrChangeSharingSettings() throws Exception {
        String owner = bearer();
        String outsider = bearer();
        String trip = createTrip(owner);
        String sharing = trip + "/sharing";

        mvc.perform(get(sharing).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.includeCosts").value(false))
                .andExpect(jsonPath("$.travelerVisibility").value("none"))
                .andExpect(jsonPath("$.token").doesNotExist());
        mvc.perform(get(sharing)).andExpect(status().isUnauthorized());
        mvc.perform(get(sharing + "/preview")).andExpect(status().isUnauthorized());
        mvc.perform(put(sharing).contentType(MediaType.APPLICATION_JSON).content(SHARING_OFF))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete(sharing)).andExpect(status().isUnauthorized());

        mvc.perform(get(sharing).header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mvc.perform(get(sharing + "/preview").header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        enable(sharing, outsider, SHARING_OFF)
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mvc.perform(delete(sharing).header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        enable(sharing, owner, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void anonymousItineraryUsesThePreviewProjectionAndGatesCosts() throws Exception {
        String owner = bearer();
        String trip = createTrip(owner);
        String sharing = trip + "/sharing";
        mvc.perform(post(trip + "/activities").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"type":"leisure","title":"Museu","startDate":"2030-06-01","endDate":"2030-06-01",
                         "startTime":"09:30","endTime":"11:00","notes":"Nota secreta",
                         "place":{"placeId":"example-id","displayName":"Museu da cidade","formattedAddress":"Rua 1","rating":4.5},
                         "cost":{"amount":"24.50","currency":"EUR"}}
                        """))
                .andExpect(status().isCreated());
        mvc.perform(post(trip + "/expenses").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"title":"Combustível e pedágios","category":"transportation",
                         "cost":{"amount":"75.50","currency":"EUR"},"notes":"Ida e volta"}
                        """))
                .andExpect(status().isCreated());

        JsonNode draft = body(mvc.perform(get(sharing + "/preview").param("includeCosts", "true")
                        .header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andReturn());
        assertThat(draft.path("budget").path("currency").asString()).isEqualTo("EUR");
        var activated = body(enable(sharing, owner, SHARING_OFF).andExpect(status().isOk()).andReturn());
        String token = activated.path("token").asString();
        assertThat(token).matches("[A-Za-z0-9_-]{43}");
        publicRead(token).andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.country").value("Portugal"))
                .andExpect(jsonPath("$.destinations[0]").value("Lisboa"))
                .andExpect(jsonPath("$.days[0].date").value("2030-06-01"))
                .andExpect(jsonPath("$.days[0].timed[0].title").value("Museu"))
                .andExpect(jsonPath("$.days[0].timed[0].startTime").value("09:30"))
                .andExpect(jsonPath("$.days[0].timed[0].endTime").value("11:00"))
                .andExpect(jsonPath("$.days[0].timed[0].place.address").value("Rua 1"))
                .andExpect(jsonPath("$.days[0].timed[0].place.rating").doesNotExist())
                .andExpect(jsonPath("$.days[0].timed[0].costAmount").doesNotExist())
                .andExpect(jsonPath("$.days[0].timed[0].notes").doesNotExist())
                .andExpect(jsonPath("$.budget").doesNotExist())
                .andExpect(jsonPath("$.expenses").doesNotExist())
                .andExpect(jsonPath("$.description").doesNotExist())
                .andExpect(jsonPath("$.profile").doesNotExist())
                .andExpect(jsonPath("$.travelers").doesNotExist())
                .andExpect(jsonPath("$.tripId").doesNotExist());

        mvc.perform(put(sharing).header(HttpHeaders.AUTHORIZATION, owner).header(TOKEN_HEADER, token)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"includeCosts":true}
                        """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").value(token));
        var published = body(publicRead(token).andExpect(status().isOk())
                .andExpect(jsonPath("$.budget.total").value("100.00"))
                .andExpect(jsonPath("$.budget.averagePerTraveler").doesNotExist())
                .andExpect(jsonPath("$.days[0].timed[0].costAmount").value("24.50"))
                .andExpect(jsonPath("$.expenses[0].title").value("Combustível e pedágios"))
                .andExpect(jsonPath("$.expenses[0].category").value("transportation"))
                .andExpect(jsonPath("$.expenses[0].costAmount").value("75.50"))
                .andReturn());
        assertThat(published).isEqualTo(draft);

        mvc.perform(put(PUBLIC_PATH).header(TOKEN_HEADER, token))
                .andExpect(status().isMethodNotAllowed());
    }

    @Test
    void sharesOnlyTheChosenTravelerProjectionAndKeepsItLive() throws Exception {
        String owner = bearer();
        String trip = createTrip(owner, 1);
        String sharing = trip + "/sharing";
        mvc.perform(get(sharing + "/preview").param("includeCosts", "true")
                        .header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.budget.hasCosts").value(false))
                .andExpect(jsonPath("$.budget.averagePerTraveler").doesNotExist());
        mvc.perform(post(trip + "/expenses").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"title":"Entrada gratuita","category":"leisure","cost":{"amount":"0.00","currency":"EUR"}}
                        """))
                .andExpect(status().isCreated());
        mvc.perform(get(sharing + "/preview").param("includeCosts", "true")
                        .header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.budget.hasCosts").value(true))
                .andExpect(jsonPath("$.budget.averagePerTraveler").value("0.00"));
        mvc.perform(post(trip + "/expenses").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"title":"Hospedagem","category":"accommodation","cost":{"amount":"100.00","currency":"EUR"}}
                        """))
                .andExpect(status().isCreated());
        addTraveler(trip, owner, "Ana");
        addTraveler(trip, owner, "Bruno");
        String token = body(enable(sharing, owner, SHARING_OFF).andExpect(status().isOk()).andReturn())
                .path("token").asString();

        for (String visibility : new String[] {"none", "count", "names"}) {
            for (boolean includeCosts : new boolean[] {false, true}) {
                var settings = Map.of("includeCosts", includeCosts, "travelerVisibility", visibility);
                mvc.perform(put(sharing).header(HttpHeaders.AUTHORIZATION, owner).header(TOKEN_HEADER, token)
                                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(settings)))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.token").value(token))
                        .andExpect(jsonPath("$.travelerVisibility").value(visibility));
                var preview = mvc.perform(get(sharing + "/preview").header(HttpHeaders.AUTHORIZATION, owner)
                                .param("includeCosts", String.valueOf(includeCosts)).param("travelerVisibility", visibility))
                        .andExpect(status().isOk()).andReturn();
                var read = publicRead(token).andExpect(status().isOk());
                if (visibility.equals("none")) read.andExpect(jsonPath("$.travelers").doesNotExist());
                else read.andExpect(jsonPath("$.travelers.count").value(3));
                if (visibility.equals("names")) {
                    read.andExpect(jsonPath("$.travelers.names.length()").value(2))
                            .andExpect(jsonPath("$.travelers.notes").doesNotExist());
                } else read.andExpect(jsonPath("$.travelers.names").doesNotExist());
                if (includeCosts) read.andExpect(jsonPath("$.budget.averagePerTraveler").value("33.33"));
                else read.andExpect(jsonPath("$.budget").doesNotExist());
                assertThat(body(read.andReturn())).isEqualTo(body(preview));
            }
        }
        String newTraveler = addTraveler(trip, owner, "Clara");
        publicRead(token).andExpect(jsonPath("$.travelers.count").value(4))
                .andExpect(jsonPath("$.travelers.names.length()").value(3))
                .andExpect(jsonPath("$.budget.averagePerTraveler").value("25.00"));
        mvc.perform(delete(trip + "/travelers/" + newTraveler).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());
        mvc.perform(put(sharing).header(HttpHeaders.AUTHORIZATION, owner).header(TOKEN_HEADER, token)
                        .contentType(MediaType.APPLICATION_JSON).content(SHARING_OFF))
                .andExpect(status().isOk()).andExpect(jsonPath("$.travelerVisibility").value("names"));
        publicRead(token).andExpect(jsonPath("$.travelers.count").value(3))
                .andExpect(jsonPath("$.travelers.names.length()").value(2))
                .andExpect(jsonPath("$.budget").doesNotExist());
        mvc.perform(put(sharing).header(HttpHeaders.AUTHORIZATION, owner).header(TOKEN_HEADER, token)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"includeCosts":false,"travelerVisibility":"none"}
                        """))
                .andExpect(status().isOk());
        assertStale(mvc.perform(put(sharing).header(HttpHeaders.AUTHORIZATION, owner).header(TOKEN_HEADER, token)
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"includeCosts":true,"travelerVisibility":"names",
                 "expectedSettings":{"includeCosts":false,"travelerVisibility":"names"}}
                """)));
        publicRead(token).andExpect(jsonPath("$.travelers").doesNotExist())
                .andExpect(jsonPath("$.budget").doesNotExist());
    }

    private String addTraveler(String trip, String owner, String name) throws Exception {
        return body(mvc.perform(post(trip + "/travelers").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("name", name, "notes", "Nota pessoal"))))
                .andExpect(status().isCreated()).andReturn()).path("id").asString();
    }

    @Test
    void followsScheduleChangesAndRevokesOldTokensEvenAfterReactivation() throws Exception {
        String owner = bearer();
        String trip = createTrip(owner);
        String sharing = trip + "/sharing";
        String token = body(enable(sharing, owner, SHARING_OFF).andExpect(status().isOk()).andReturn())
                .path("token").asString();
        String activityId = body(mvc.perform(post(trip + "/activities")
                        .header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                        {"type":"leisure","title":"Praia","startDate":"2030-06-01","endDate":"2030-06-01"}
                        """))
                .andExpect(status().isCreated()).andReturn()).path("id").asString();

        publicRead(token).andExpect(jsonPath("$.days[0].untimed[0].title").value("Praia"));
        var selection = Map.of("sourceDate", "2030-06-01", "destinationDate", "2030-06-02",
                "activityIds", new String[] {activityId});
        String moveToken = body(mvc.perform(post(trip + "/activities/move/preview")
                        .header(HttpHeaders.AUTHORIZATION, owner).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(selection)))
                .andExpect(status().isOk()).andReturn()).path("previewToken").asString();
        mvc.perform(post(trip + "/activities/move").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                "sourceDate", selection.get("sourceDate"),
                                "destinationDate", selection.get("destinationDate"),
                                "activityIds", selection.get("activityIds"),
                                "previewToken", moveToken, "acceptOverlaps", false))))
                .andExpect(status().isOk());
        publicRead(token).andExpect(jsonPath("$.days[0].untimed").isEmpty())
                .andExpect(jsonPath("$.days[1].untimed[0].title").value("Praia"));

        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(delete(sharing).header(HttpHeaders.AUTHORIZATION, owner))
                    .andExpect(status().isNoContent());
        }
        assertUnavailable(publicRead(token));
        assertUnavailable(publicRead("invalid"));
        assertUnavailable(publicRead("A".repeat(43)));
        assertUnavailable(mvc.perform(get(PUBLIC_PATH)));
        assertStale(mvc.perform(put(sharing).header(HttpHeaders.AUTHORIZATION, owner).header(TOKEN_HEADER, token)
                .contentType(MediaType.APPLICATION_JSON).content(SHARING_OFF)));

        String newToken = body(enable(sharing, owner, SHARING_OFF).andExpect(status().isOk()).andReturn())
                .path("token").asString();
        assertThat(newToken).isNotEqualTo(token);
        assertStale(mvc.perform(delete(sharing).header(HttpHeaders.AUTHORIZATION, owner).header(TOKEN_HEADER, token)));
        assertUnavailable(publicRead(token));
        publicRead(newToken).andExpect(status().isOk());
        mvc.perform(delete(trip).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isNoContent());
        assertUnavailable(publicRead(newToken));
    }

    private static void assertUnavailable(ResultActions read) throws Exception {
        read.andExpect(status().isNotFound())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("SHARED_ITINERARY_NOT_FOUND"));
    }

    private static void assertStale(ResultActions change) throws Exception {
        change.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TRIP_SHARING_CHANGED"));
    }

    private ResultActions publicRead(String token) throws Exception {
        return mvc.perform(get(PUBLIC_PATH).header(TOKEN_HEADER, token));
    }

    private ResultActions enable(String path, String owner, String settings) throws Exception {
        return mvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, owner)
                .contentType(MediaType.APPLICATION_JSON).content(settings));
    }

    private String createTrip(String owner) throws Exception {
        return createTrip(owner, null);
    }

    private String createTrip(String owner, Integer manualCount) throws Exception {
        var trip = body(mvc.perform(post("/trips").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"name":"Roteiro de Lisboa","description":"Planejamento particular",
                         "country":{"code":"PT","name":"Portugal"},"destinations":["Lisboa"],
                         "startDate":"2030-06-01","endDate":"2030-06-03","defaultCurrency":"EUR",
                         "profile":{"travelerCount":%s}}
                        """.formatted(manualCount)))
                .andExpect(status().isCreated()).andReturn());
        return "/trips/" + trip.path("id").asString();
    }

    private String bearer() {
        String id = UUID.randomUUID().toString();
        var user = users.upsertByGoogleIdentity(new GoogleIdentity(id, id + "@example.com", "Viajante", null));
        return "Bearer " + tokens.issue(user).accessToken();
    }

    private JsonNode body(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }
}
