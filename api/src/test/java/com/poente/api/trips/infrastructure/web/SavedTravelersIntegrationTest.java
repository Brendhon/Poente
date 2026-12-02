package com.poente.api.trips.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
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
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SavedTravelersIntegrationTest {
    private static final String SAVED = "/profile/saved-travelers";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AuthUserRepository users;
    @Autowired SessionTokenService tokens;

    @Test
    void copiesCurrentSavedPreferencesWithoutChangingEarlierRosters() throws Exception {
        String auth = bearer();
        String old = trip(auth, "Natal em família", "2024-12-20", "{}",
                List.of(Map.of("name", "Joana", "notes", "Pausas", "saveForFuture", true),
                        Map.of("name", "Paulo")));
        var saved = body(read(auth, SAVED).andExpect(status().isOk())).at("/items/0");
        String savedId = saved.path("id").asString();
        var self = body(read(auth, SAVED)).path("self");
        assertThat(self.at("/details/name").asString()).isEqualTo("Viajante");
        var candidate = savedCandidate(saved);
        String target = trip(auth, "Grupo em Recife", "2030-03-10", "{\"travelerCount\":1}", List.of());

        var reuse = roster(target) + "/reuse";
        write(auth, reuse, Map.of("travelers", List.of(candidate, candidate)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].personKey").value(savedId));
        write(auth, reuse, Map.of("travelers", List.of(candidate), "alreadyCounted", true))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.manualTravelerCount").value(1));

        mvc.perform(put(SAVED + "/" + savedId).header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Jo","preferredPace":"relaxed","travelInterests":["Trilhas","cafés"]}
                                """))
                .andExpect(status().isOk());
        read(auth, roster(old)).andExpect(jsonPath("$.items[0].name").value("Joana"));
        write(auth, reuse, Map.of("travelers", List.of(candidate))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TRAVELER_REVIEW_STALE"));

        var previews = body(read(auth, roster(old) + "/reuse-preview").andExpect(status().isOk()));
        assertThat(names(previews)).containsExactly("Jo", "Paulo");
        assertThat(previews.at("/0/details/preferredPace").asString()).isEqualTo("relaxed");
        var sourceList = body(read(auth, "/trips/traveler-sources?q=Natal").andExpect(status().isOk()));
        assertThat(sourceList.at("/items/0/id").asString()).isEqualTo(old);

        String created = trip(auth, "Grupo em Lisboa", "2030-04-10", "{}",
                List.of(Map.of("reuse", reviewed(previews.get(0))), Map.of("reuse", reviewed(previews.get(1))), Map.of("reuse", reviewed(self))));
        read(auth, roster(created)).andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.items[0].travelInterests[0]").value("trilhas"))
                .andExpect(jsonPath("$.items[2].name").value("Viajante"));

        String linkedTraveler = body(read(auth, roster(created))).at("/items/0/id").asString();
        mvc.perform(put(roster(created) + "/" + linkedTraveler).header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"name":"Jo","notes":"Levar água"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredPace").value("relaxed"))
                .andExpect(jsonPath("$.travelInterests[0]").value("trilhas"));

        mvc.perform(delete(SAVED + "/" + savedId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNoContent());
        var fallback = body(read(auth, roster(old) + "/reuse-preview"));
        assertThat(names(fallback)).containsExactly("Joana", "Paulo");
        read(auth, roster(created)).andExpect(jsonPath("$.items[0].name").value("Jo"));
        write(auth, roster(created) + "/reuse", Map.of("travelers", List.of(reviewed(fallback.get(0)), reviewed(fallback.get(1)))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(3));
    }

    @Test
    void enforcesOwnershipAndRollsBackBothSavedAndTripWrites() throws Exception {
        String owner = bearer();
        String other = bearer();
        String base = trip(owner, "Viagem de origem", "2024-12-20", "{}", List.of(Map.of("name", "Pessoa")));
        String futureSource = trip(owner, "Viagem futura", "2099-12-20", "{}", List.of(Map.of("name", "Pessoa")));
        String target = trip(other, "Viagem de destino", "2030-03-10", "{}", List.of());
        var saved = body(write(owner, SAVED, Map.of("name", "Perfil privado")).andExpect(status().isCreated()));
        String savedId = saved.path("id").asString();
        read(other, SAVED).andExpect(jsonPath("$.items").isEmpty());
        read(other, SAVED + "/" + savedId).andExpect(status().isNotFound());
        mvc.perform(delete(SAVED + "/" + savedId).header(HttpHeaders.AUTHORIZATION, other))
                .andExpect(status().isNotFound());
        mvc.perform(put(SAVED + "/" + savedId).header(HttpHeaders.AUTHORIZATION, other)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Outro\"}"))
                .andExpect(status().isNotFound());
        read(other, "/trips/traveler-sources").andExpect(jsonPath("$.items").isEmpty());
        read(other, roster(base) + "/reuse-preview").andExpect(status().isNotFound());
        read(owner, roster(futureSource) + "/reuse-preview").andExpect(status().isBadRequest());
        write(owner, roster(target) + "/reuse", Map.of("travelers", List.of(savedCandidate(saved))))
                .andExpect(status().isNotFound());
        write(other, roster(target) + "/reuse", Map.of("travelers", List.of(savedCandidate(saved))))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SAVED_TRAVELER_NOT_FOUND"));

        write(other, "/trips", tripBody("Grupo inválido", "2030-04-10", "{\"travelerCount\":99}",
                List.of(Map.of("name", "Nova pessoa", "saveForFuture", true))))
                .andExpect(status().isBadRequest());
        read(other, SAVED).andExpect(jsonPath("$.items").isEmpty());
        read(other, "/trips").andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void serializesConcurrentReuseAndConsumesOnlyOneUnnamedPlace() throws Exception {
        String auth = bearer();
        String trip = trip(auth, "Grupo concorrente", "2030-03-10", "{\"travelerCount\":1}", List.of());
        var candidate = savedCandidate(body(write(auth, SAVED, Map.of("name", "Nina"))));
        var start = new CountDownLatch(1);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var attempts = java.util.stream.IntStream.range(0, 2).mapToObj(i -> executor.submit(() -> {
                start.await();
                write(auth, roster(trip) + "/reuse", Map.of("travelers", List.of(candidate), "alreadyCounted", true))
                        .andExpect(status().isOk());
                return true;
            })).toList();
            start.countDown();
            for (var result : attempts) assertThat(result.get()).isTrue();
        }
        read(auth, roster(trip)).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.manualTravelerCount").doesNotExist());
    }

    private static List<String> names(JsonNode candidates) {
        return java.util.stream.StreamSupport.stream(candidates.spliterator(), false)
                .map(candidate -> candidate.at("/details/name").asString()).toList();
    }

    private static Map<String, Object> reviewed(JsonNode candidate) {
        return Map.of("reference", candidate.path("reference"), "details", candidate.path("details"));
    }

    private static Map<String, Object> savedCandidate(JsonNode saved) {
        return Map.of("reference", Map.of("travelerId", saved.path("id").asString()), "details", saved.path("details"));
    }

    private String trip(String auth, String name, String date, String profile, List<?> travelers) throws Exception {
        return body(write(auth, "/trips", tripBody(name, date, profile, travelers))
                .andExpect(status().isCreated())).path("id").asString();
    }

    private String tripBody(String name, String date, String profile, List<?> travelers) {
        return """
                {"name":"%s","country":{"code":"BR","name":"Brasil"},"startDate":"%s","endDate":"%s",
                "profile":%s,"travelers":%s}
                """.formatted(name, date, date, profile, json.writeValueAsString(travelers));
    }

    private static String roster(String trip) {
        return "/trips/" + trip + "/travelers";
    }

    private ResultActions read(String auth, String route) throws Exception {
        return mvc.perform(get(route).header(HttpHeaders.AUTHORIZATION, auth));
    }

    private ResultActions write(String auth, String route, Object payload) throws Exception {
        return mvc.perform(post(route).header(HttpHeaders.AUTHORIZATION, auth)
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload instanceof String value ? value : json.writeValueAsString(payload)));
    }

    private JsonNode body(ResultActions response) throws Exception {
        return json.readTree(response.andReturn().getResponse().getContentAsString());
    }

    private String bearer() {
        String suffix = UUID.randomUUID().toString();
        var user = users.upsertByGoogleIdentity(new GoogleIdentity(suffix, suffix + "@example.com", "Viajante", null));
        return "Bearer " + tokens.issue(user).accessToken();
    }
}
