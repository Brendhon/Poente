package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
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
class TripCalendarIntegrationTest {
    private static final String ZONE = "Europe/Lisbon";
    private static final String DAY = "2030-06-01";
    private static final String GENERATION_HEADER = "X-Trip-Calendar-Generation";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AuthUserRepository users;
    @Autowired SessionTokenService tokens;

    @Test
    void protectsAllManagementRoutesAndValidatesTimeZoneForTheOwner() throws Exception {
        String owner = bearer();
        String outsider = bearer();
        String path = createTrip(owner) + "/calendar";

        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(put(path).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(path + "/rotate")).andExpect(status().isUnauthorized());
        mvc.perform(delete(path)).andExpect(status().isUnauthorized());

        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        configure(path, outsider, "Invalid").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mvc.perform(post(path + "/rotate").header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));
        mvc.perform(delete(path).header(HttpHeaders.AUTHORIZATION, outsider))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRIP_NOT_FOUND"));

        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false)).andExpect(jsonPath("$.feedPath").doesNotExist());
        configure(path, owner, "+01:00").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
        mvc.perform(post(path + "/rotate").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CALENDAR_NOT_ACTIVE"));
    }

    @Test
    void keepsLinkOnZoneChangesAndInvalidatesItOnRotationRevocationAndTripDeletion() throws Exception {
        String owner = bearer();
        String trip = createTrip(owner);
        String path = trip + "/calendar";
        String original = feedPath(configure(path, owner, ZONE));

        assertThat(feedPath(configure(path, owner, "America/Sao_Paulo"))).isEqualTo(original);
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.timeZone").value("America/Sao_Paulo"))
                .andExpect(jsonPath("$.feedPath").value(original));
        assertThat(readFeed(original)).contains("BEGIN:VCALENDAR\r\n", "END:VCALENDAR\r\n");

        String rotated = feedPath(mvc.perform(post(path + "/rotate").header(HttpHeaders.AUTHORIZATION, owner)));
        assertThat(rotated).isNotEqualTo(original);
        unavailable(original);
        unavailable("/calendar/invalid.ics");
        unavailable(rotated.replaceFirst("\\.[A-Za-z0-9_-]{43}\\.ics", "." + "A".repeat(43) + ".ics"));
        readFeed(rotated);

        mvc.perform(delete(path).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isNoContent());
        mvc.perform(delete(path).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isNoContent());
        unavailable(rotated);
        String reactivated = feedPath(configure(path, owner, ZONE));
        assertThat(reactivated).isNotIn(original, rotated);
        mvc.perform(delete(trip).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isNoContent());
        unavailable(reactivated);
    }

    @Test
    void includesEveryStatusAndReflectsEditMoveAndDeleteWithTheSameEventUid() throws Exception {
        String owner = bearer();
        String trip = createTrip(owner);
        String feedPath = feedPath(configure(trip + "/calendar", owner, ZONE));
        var place = Map.of("placeId", "ChIJcalendar", "displayName", "Museu Nacional do Prado",
                "formattedAddress", "C. de Ruiz de Alarcón, 23, Madrid", "latitude", 40.4137818,
                "longitude", -3.6921271, "googleMapsUri", "https://maps.google.com/?cid=12345");
        var activity = new HashMap<String, Object>(Map.of("type", "leisure", "title", "Café",
                "startDate", DAY, "endDate", DAY, "startTime", "09:00", "notes", "shared-note", "place", place));
        String activityId = body(mvc.perform(post(trip + "/activities").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(activity)))
                .andExpect(status().isCreated()).andReturn()).path("id").asString();
        String uid = "UID:" + activityId + "@poente";

        assertThat(readFeed(feedPath).replace("\r\n ", "")).contains(uid, "SUMMARY:Café\r\n", "DTSTART:20300601T080000Z",
                "LOCATION:Museu Nacional do Prado\\, C. de Ruiz de Alarcón\\, 23\\, Madrid\r\n",
                "GEO:40.4137818;-3.6921271\r\n",
                "DESCRIPTION:shared-note\\n\\nhttps://maps.google.com/?cid=12345\r\n");

        activity.put("title", "Café no centro");
        activity.put("status", "booked");
        mvc.perform(put(trip + "/activities/" + activityId).header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(activity)))
                .andExpect(status().isOk());
        assertThat(readFeed(feedPath)).contains(uid, "SUMMARY:Café no centro\r\n").doesNotContain("SUMMARY:Café\r\n");

        var move = new HashMap<String, Object>(Map.of("sourceDate", DAY, "destinationDate", "2030-06-02",
                "activityIds", new String[] {activityId}));
        String previewToken = body(mvc.perform(post(trip + "/activities/move/preview")
                        .header(HttpHeaders.AUTHORIZATION, owner).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(move))).andExpect(status().isOk()).andReturn())
                .path("previewToken").asString();
        move.put("previewToken", previewToken);
        move.put("acceptOverlaps", false);
        mvc.perform(post(trip + "/activities/move").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(move)))
                .andExpect(status().isOk());
        assertThat(readFeed(feedPath)).contains(uid, "DTSTART:20300602T080000Z").doesNotContain("DTSTART:20300601T080000Z");

        mvc.perform(delete(trip + "/activities/" + activityId).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());
        assertThat(readFeed(feedPath)).doesNotContain(uid, "BEGIN:VEVENT");
    }

    @Test
    void rejectsStaleChangesAfterRevocationOrRotation() throws Exception {
        String owner = bearer();
        String path = createTrip(owner) + "/calendar";
        String original = body(configure(path, owner, ZONE).andExpect(status().isOk()).andReturn())
                .path("generation").asString();
        String active = feedPath(mvc.perform(post(path + "/rotate").header(HttpHeaders.AUTHORIZATION, owner)
                .header(GENERATION_HEADER, original)));

        mvc.perform(delete(path).header(HttpHeaders.AUTHORIZATION, owner).header(GENERATION_HEADER, original))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CALENDAR_CHANGED"));
        readFeed(active);

        String rotated = body(mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andReturn()).path("generation").asString();
        mvc.perform(delete(path).header(HttpHeaders.AUTHORIZATION, owner).header(GENERATION_HEADER, rotated))
                .andExpect(status().isNoContent());
        mvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, owner).header(GENERATION_HEADER, rotated)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"timeZone":"America/Sao_Paulo"}
                        """))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CALENDAR_CHANGED"));
        unavailable(active);
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
    }

    private ResultActions configure(String path, String owner, String zone) throws Exception {
        return mvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, owner).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("timeZone", zone))));
    }

    private String feedPath(ResultActions response) throws Exception {
        return body(response.andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn()).path("feedPath").asString();
    }

    private String readFeed(String path) throws Exception {
        return mvc.perform(get(path).accept("text/calendar")).andExpect(status().isOk())
                .andExpect(content().contentType("text/calendar;charset=UTF-8"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private void unavailable(String path) throws Exception {
        mvc.perform(get(path).accept("text/calendar")).andExpect(status().isNotFound())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.code").value("CALENDAR_FEED_NOT_FOUND"));
    }

    private String createTrip(String owner) throws Exception {
        return "/trips/" + body(mvc.perform(post("/trips").header(HttpHeaders.AUTHORIZATION, owner)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                        {"name":"Roteiro de Lisboa","country":{"code":"PT","name":"Portugal"},
                         "destinations":["Lisboa"],"startDate":"2030-06-01","endDate":"2030-06-03","defaultCurrency":"EUR"}
                        """))
                .andExpect(status().isCreated()).andReturn()).path("id").asString();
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
