package com.poente.api.places.infrastructure.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.GoogleIdentity;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.auth.domain.port.SessionTokenService;
import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.GeoCircle;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceNearbySearchQuery;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PlacesIntegrationTest {

    private static final HttpServer STUB_SERVER;
    private static final List<RecordedUpstreamCall> UPSTREAM_CALLS = new CopyOnWriteArrayList<>();
    private static final AtomicReference<UpstreamHandler> HANDLER = new AtomicReference<>();

    static {
        try {
            STUB_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            STUB_SERVER.createContext("/", exchange -> {
                byte[] requestBytes = exchange.getRequestBody().readAllBytes();
                UPSTREAM_CALLS.add(new RecordedUpstreamCall(
                        exchange.getRequestMethod(),
                        exchange.getRequestURI().toString(),
                        exchange.getRequestHeaders().getFirst("X-Goog-Api-Key"),
                        exchange.getRequestHeaders().getFirst("X-Goog-FieldMask"),
                        new String(requestBytes, StandardCharsets.UTF_8)));
                UpstreamHandler current = HANDLER.get();
                if (current == null) {
                    sendJson(exchange, 500, "{\"error\":\"no stub configured\"}");
                    return;
                }
                current.handle(exchange);
            });
            STUB_SERVER.start();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to start stub Google Places server", ex);
        }
    }

    @DynamicPropertySource
    static void registerPlacesProperties(DynamicPropertyRegistry registry) {
        registry.add(
                "app.places.base-url",
                () -> "http://127.0.0.1:" + STUB_SERVER.getAddress().getPort() + "/v1");
        registry.add("app.places.timeout", () -> "PT0.25S");
        registry.add("app.places.details-cache-ttl", () -> "PT15M");
        registry.add("app.places.details-cache-max-size", () -> "50");
    }

    @AfterAll
    static void stopServer() {
        STUB_SERVER.stop(0);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AuthUserRepository authUserRepository;

    @Autowired
    private SessionTokenService sessionTokenService;

    @Autowired
    private GetPlaceDetailsUseCase placeDetails;

    @Autowired
    private SearchPlacesUseCase searchPlaces;

    @BeforeEach
    void resetStub() {
        UPSTREAM_CALLS.clear();
        HANDLER.set(null);
    }

    @Test
    void endpointsRequireAuthentication() throws Exception {
        mockMvc.perform(post("/places/autocomplete")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"input\":\"Lisboa\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/places/ChIJ123"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/places/ChIJ123/photos"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        assertThat(UPSTREAM_CALLS).isEmpty();
    }

    @Test
    void textAndNearbySearchRequireAuthentication() throws Exception {
        for (String route : List.of("/places/search-text", "/places/search-nearby")) {
            mockMvc.perform(post(route).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        }
        assertThat(UPSTREAM_CALLS).isEmpty();
    }

    @Test
    void textAndNearbySearchForwardFiltersAndReturnOnlyListFields() throws Exception {
        String auth = bearerForNewUser();
        HANDLER.set(exchange -> sendJson(exchange, 200, """
                {"places":[{"id":"ChIJcafe","displayName":{"text":"Café Lisboa"},
                "formattedAddress":"Rua do Café","rating":4.8}]}
                """));

        mockMvc.perform(post("/places/search-text")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"textQuery":"  Cafés em Lisboa  ","includedType":"cafe",
                                "locationBias":{"latitude":0,"longitude":180,"radius":1}}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.places[0].placeId").value("ChIJcafe"))
                .andExpect(jsonPath("$.places[0].displayName").value("Café Lisboa"))
                .andExpect(jsonPath("$.places[0].formattedAddress").value("Rua do Café"))
                .andExpect(jsonPath("$.places[0].rating").doesNotExist());

        for (String rank : List.of("DISTANCE", "POPULARITY")) {
            mockMvc.perform(post("/places/search-nearby")
                            .header(HttpHeaders.AUTHORIZATION, auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"locationRestriction":{"latitude":-90,"longitude":0,"radius":50000},
                                    "includedPrimaryTypes":["restaurant","cafe"],"rankPreference":"%s"}
                                    """.formatted(rank)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.places[0].placeId").value("ChIJcafe"));
        }

        assertThat(UPSTREAM_CALLS).extracting(RecordedUpstreamCall::uri)
                .containsExactly("/v1/places:searchText", "/v1/places:searchNearby", "/v1/places:searchNearby");
        assertThat(UPSTREAM_CALLS).allSatisfy(call -> {
            assertThat(call.method()).isEqualTo("POST");
            assertThat(call.fieldMask()).isEqualTo("places.id,places.displayName.text,places.formattedAddress");
            assertThat(call.apiKey()).isNotBlank();
        });
        JsonNode text = objectMapper.readTree(UPSTREAM_CALLS.getFirst().body());
        assertThat(text.path("languageCode").asString()).isEqualTo("pt-BR");
        assertThat(text.path("textQuery").asString()).isEqualTo("Cafés em Lisboa");
        assertThat(text.path("includedType").asString()).isEqualTo("cafe");
        assertThat(text.path("pageSize").asInt()).isEqualTo(10);
        assertThat(text.at("/locationBias/circle/center/longitude").asDouble()).isEqualTo(180);
        assertThat(text.at("/locationBias/circle/radius").asDouble()).isEqualTo(1);

        JsonNode nearby = objectMapper.readTree(UPSTREAM_CALLS.get(1).body());
        assertThat(nearby.path("languageCode").asString()).isEqualTo("pt-BR");
        assertThat(nearby.path("rankPreference").asString()).isEqualTo("DISTANCE");
        assertThat(nearby.path("maxResultCount").asInt()).isEqualTo(10);
        assertThat(nearby.path("includedPrimaryTypes").get(1).asString()).isEqualTo("cafe");
        assertThat(nearby.at("/locationRestriction/circle/center/latitude").asDouble()).isEqualTo(-90);
        assertThat(nearby.at("/locationRestriction/circle/radius").asDouble()).isEqualTo(50000);
        assertThat(objectMapper.readTree(UPSTREAM_CALLS.get(2).body()).path("rankPreference").asString())
                .isEqualTo("POPULARITY");
    }

    @Test
    void rejectInvalidSearchQueriesBeforeCallingGoogle() throws Exception {
        String auth = bearerForNewUser();
        Map<String, List<String>> invalidBodies = Map.of(
                "/places/search-text",
                List.of("""
                        {"textQuery":" "}
                        """, """
                        {"textQuery":"cafe","includedType":"invalid type"}
                        """, """
                        {"textQuery":"cafe","includedType":"made_up_type"}
                        """),
                "/places/search-nearby",
                List.of("""
                        {"rankPreference":"DISTANCE"}
                        """, """
                        {"locationRestriction":{"latitude":91,"longitude":180,"radius":1},"rankPreference":"DISTANCE"}
                        """, """
                        {"locationRestriction":{"latitude":0,"longitude":181,"radius":1},"rankPreference":"DISTANCE"}
                        """, """
                        {"locationRestriction":{"latitude":0,"longitude":0,"radius":0},"rankPreference":"DISTANCE"}
                        """, """
                        {"locationRestriction":{"latitude":0,"longitude":0,"radius":50001},"rankPreference":"DISTANCE"}
                        """, """
                        {"locationRestriction":{"latitude":0,"longitude":0,"radius":1},"rankPreference":"LATEST"}
                        """, """
                        {"locationRestriction":{"latitude":0,"longitude":0,"radius":1},"rankPreference":0}
                        """, """
                        {"locationRestriction":{"latitude":0,"longitude":0,"radius":1},"rankPreference":"DISTANCE",
                         "includedPrimaryTypes":["(regions)",null]}
                        """, """
                        {"locationRestriction":{"latitude":0,"longitude":0,"radius":1},"rankPreference":"DISTANCE",
                         "includedPrimaryTypes":["restaurant","street_address"]}
                        """));
        for (var route : invalidBodies.entrySet()) {
            for (String payload : route.getValue()) {
                mockMvc.perform(post(route.getKey())
                                .header(HttpHeaders.AUTHORIZATION, auth)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
            }
        }
        assertThat(UPSTREAM_CALLS).isEmpty();
    }

    @Test
    void mapSearchEmptyResultsAndUpstreamFailure() throws Exception {
        String auth = bearerForNewUser();
        HANDLER.set(exchange -> sendJson(exchange, 200, "{}"));
        mockMvc.perform(post("/places/search-text")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"textQuery":"Lisboa"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.places").isEmpty());

        HANDLER.set(exchange -> sendJson(exchange, 429, "{}"));
        mockMvc.perform(post("/places/search-nearby")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"locationRestriction":{"latitude":0,"longitude":0,"radius":2000},
                                "rankPreference":"DISTANCE"}
                                """))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("PLACES_UNAVAILABLE"));
    }

    @Test
    void autocompleteForwardsValidatedQueryAndMinimalFieldMask() throws Exception {
        String auth = bearerForNewUser();
        HANDLER.set(exchange -> sendJson(
                exchange,
                200,
                """
                {
                  "suggestions": [
                    {
                      "placePrediction": {
                        "placeId": "ChIJ-lisbon-1",
                        "text": { "text": "Castelo de São Jorge, Lisboa" },
                        "structuredFormat": {
                          "mainText": { "text": "Castelo de São Jorge" },
                          "secondaryText": { "text": "Lisboa, Portugal" }
                        },
                        "types": ["tourist_attraction", "historic_site"]
                      }
                    }
                  ]
                }
                """));

        Map<String, Object> body = Map.of(
                "input", "Castelo",
                "locationBias", Map.of("latitude", 38.7139, "longitude", -9.1334, "radius", 5000),
                "includedPrimaryTypes", List.of("tourist_attraction"),
                "sessionToken", "session-abc-123");

        mockMvc.perform(post("/places/autocomplete")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.suggestions.length()").value(1))
                .andExpect(jsonPath("$.suggestions[0].placeId").value("ChIJ-lisbon-1"))
                .andExpect(jsonPath("$.suggestions[0].mainText").value("Castelo de São Jorge"))
                .andExpect(jsonPath("$.suggestions[0].secondaryText").value("Lisboa, Portugal"))
                .andExpect(jsonPath("$.suggestions[0].types[0]").value("tourist_attraction"));

        assertThat(UPSTREAM_CALLS).hasSize(1);
        RecordedUpstreamCall call = UPSTREAM_CALLS.get(0);
        assertThat(call.method()).isEqualTo("POST");
        assertThat(call.uri()).isEqualTo("/v1/places:autocomplete");
        assertThat(call.apiKey()).isEqualTo("test-places-api-key");
        assertThat(call.fieldMask()).isNotBlank().doesNotContain("*").doesNotContain(" ");
        assertThat(call.body()).contains("\"languageCode\":\"pt-BR\"").contains("session-abc-123");
    }

    @Test
    void invalidInputsFailBeforeCallingGooglePlaces() throws Exception {
        String auth = bearerForNewUser();

        List<String> invalidJsonBodies = List.of(
                "{\"input\":\"\"}",
                "{\"input\":\"   \"}",
                "{\"input\":\"Café\",\"locationBias\":{\"latitude\":91,\"longitude\":0,\"radius\":1000}}",
                "{\"input\":\"Café\",\"locationBias\":{\"latitude\":0,\"longitude\":-181,\"radius\":1000}}",
                "{\"input\":\"Café\",\"locationBias\":{\"latitude\":0,\"longitude\":0,\"radius\":0}}",
                "{\"input\":\"Café\",\"locationBias\":{\"latitude\":0,\"longitude\":0,\"radius\":50001}}",
                "{\"input\":\"Café\",\"includedPrimaryTypes\":[\"a\",\"b\",\"c\",\"d\",\"e\",\"f\"]}");

        for (String payload : invalidJsonBodies) {
            mockMvc.perform(post("/places/autocomplete")
                            .header(HttpHeaders.AUTHORIZATION, auth)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }

        mockMvc.perform(post("/places/autocomplete")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        mockMvc.perform(get("/places/invalid$place").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        assertThat(UPSTREAM_CALLS).isEmpty();
    }

    @Test
    void persistedLanguageWinsOverRequestHeaderForAllPlaceLookups() throws Exception {
        AuthUser user = newUser();
        String auth = "Bearer " + sessionTokenService.issue(user).accessToken();
        authUserRepository.updatePreferredLocale(user.id(), SupportedLocale.EN);
        String placeId = "ChIJ-localized-" + UUID.randomUUID();
        HANDLER.set(exchange -> sendJson(exchange, 200, exchange.getRequestMethod().equals("GET")
                ? "{\"displayName\":{\"text\":\"Museum\"}}"
                : "{}"));

        mockMvc.perform(post("/places/autocomplete")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .header(HttpHeaders.ACCEPT_LANGUAGE, "pt-BR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"input\":\"Museum\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/places/search-text")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .header(HttpHeaders.ACCEPT_LANGUAGE, "pt-BR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"textQuery\":\"Museum\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/places/search-nearby")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .header(HttpHeaders.ACCEPT_LANGUAGE, "pt-BR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"locationRestriction":{"latitude":1,"longitude":2,"radius":500},
                                 "rankPreference":"DISTANCE"}
                                """))
                .andExpect(status().isOk());
        mockMvc.perform(get("/places/" + placeId)
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .header(HttpHeaders.ACCEPT_LANGUAGE, "pt-BR"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Museum"));

        assertThat(UPSTREAM_CALLS).hasSize(4);
        for (RecordedUpstreamCall call : UPSTREAM_CALLS.subList(0, 3)) {
            assertThat(objectMapper.readTree(call.body()).path("languageCode").asString()).isEqualTo("en");
        }
        assertThat(UPSTREAM_CALLS.getLast().uri()).endsWith("?languageCode=en");

        var principal = new AuthPrincipal(user.id(), user.email(), user.name());
        assertThat(placeDetails.execute(principal, new PlaceDetailsQuery(placeId, null)).displayName())
                .isEqualTo("Museum");
        searchPlaces.searchText(principal, new PlaceTextSearchQuery("Museum", null, null));
        searchPlaces.searchNearby(principal, new PlaceNearbySearchQuery(
                new GeoCircle(1, 2, 500), List.of(), PlaceNearbySearchQuery.RankPreference.DISTANCE));
        assertThat(UPSTREAM_CALLS).hasSize(6);
        for (RecordedUpstreamCall call : UPSTREAM_CALLS.subList(4, 6)) {
            assertThat(objectMapper.readTree(call.body()).path("languageCode").asString()).isEqualTo("en");
        }
    }

    @Test
    void detailsCachePartitionsByResolvedLanguageAndUsesPortugueseForUnsupportedHeader() throws Exception {
        String auth = bearerForNewUser();
        String placeId = "ChIJ-localized-cache-" + UUID.randomUUID();
        HANDLER.set(exchange -> {
            boolean english = exchange.getRequestURI().getQuery().contains("languageCode=en");
            sendJson(exchange, 200, """
                    {"displayName":{"text":"%s"},"formattedAddress":"%s"}
                    """.formatted(english ? "Museum" : "Museu", english ? "Museum Street" : "Rua do Museu"));
        });

        for (int pass = 0; pass < 2; pass++) {
            mockMvc.perform(get("/places/" + placeId)
                            .header(HttpHeaders.AUTHORIZATION, auth)
                            .header(HttpHeaders.ACCEPT_LANGUAGE, "es, en-GB;q=0.8, pt-BR;q=0.5"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.displayName").value("Museum"))
                    .andExpect(jsonPath("$.formattedAddress").value("Museum Street"));
            mockMvc.perform(get("/places/" + placeId)
                            .header(HttpHeaders.AUTHORIZATION, auth)
                            .header(HttpHeaders.ACCEPT_LANGUAGE, "es"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.displayName").value("Museu"))
                    .andExpect(jsonPath("$.formattedAddress").value("Rua do Museu"));
        }
        assertThat(UPSTREAM_CALLS).extracting(RecordedUpstreamCall::uri).containsExactly(
                "/v1/places/" + placeId + "?languageCode=en", "/v1/places/" + placeId + "?languageCode=pt-BR");
    }

    @Test
    void placeDetailsCachesNormalizedResponseAcrossRequests() throws Exception {
        String auth = bearerForNewUser();
        String placeId = "ChIJ-cache-" + UUID.randomUUID();
        HANDLER.set(exchange -> sendJson(
                exchange,
                200,
                """
                {
                  "id": "%s",
                  "displayName": { "text": "Pastéis de Belém" },
                  "formattedAddress": "R. de Belém 84, Lisboa",
                  "location": { "latitude": 38.6975, "longitude": -9.2033 },
                  "primaryType": "bakery",
                  "types": ["bakery", "cafe"],
                  "rating": 4.7,
                  "userRatingCount": 89000,
                  "regularOpeningHours": {
                    "weekdayDescriptions": ["segunda-feira: 08:00 – 22:00"]
                  },
                  "priceLevel": "PRICE_LEVEL_INEXPENSIVE",
                  "priceRange": {
                    "startPrice": { "currencyCode": "EUR", "units": "5", "nanos": 0 },
                    "endPrice": { "currencyCode": "EUR", "units": "15", "nanos": 0 }
                  },
                  "websiteUri": "https://pasteisdebelem.pt",
                  "internationalPhoneNumber": "+351 21 363 7423",
                  "googleMapsUri": "https://maps.google.com/?cid=99"
                }
                """
                        .formatted(placeId)));

        mockMvc.perform(get("/places/" + placeId)
                        .param("sessionToken", "sess-close-1")
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.placeId").value(placeId))
                .andExpect(jsonPath("$.displayName").value("Pastéis de Belém"))
                .andExpect(jsonPath("$.priceRange.startPrice.currencyCode").value("EUR"))
                .andExpect(jsonPath("$.priceRange.startPrice.amount").value(5));

        mockMvc.perform(get("/places/" + placeId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.placeId").value(placeId))
                .andExpect(jsonPath("$.displayName").value("Pastéis de Belém"));

        assertThat(UPSTREAM_CALLS).hasSize(1);
        RecordedUpstreamCall call = UPSTREAM_CALLS.get(0);
        assertThat(call.method()).isEqualTo("GET");
        assertThat(call.uri())
                .isEqualTo("/v1/places/" + placeId + "?languageCode=pt-BR&sessionToken=sess-close-1");
        assertThat(call.fieldMask()).isNotBlank().doesNotContain("*").doesNotContain(" ");
    }

    @Test
    void placePhotosResolveImageUrlsFromCachedDetailsWithoutExposingPhotoNames() throws Exception {
        String auth = bearerForNewUser();
        String placeId = "ChIJ-photos-" + UUID.randomUUID();
        HANDLER.set(exchange -> {
            String path = exchange.getRequestURI().getPath();
            if (path.endsWith("/media")) {
                String ref = path.substring(path.lastIndexOf("/photos/") + 8, path.length() - 6);
                sendJson(exchange, 200, "{\"photoUri\":\"https://lh3.googleusercontent.com/p/" + ref + "\"}");
                return;
            }
            sendJson(
                    exchange,
                    200,
                    """
                    {
                      "id": "%1$s",
                      "displayName": { "text": "Hotel Sandton" },
                      "photos": [
                        { "name": "places/%1$s/photos/a", "widthPx": 4032, "heightPx": 3024,
                          "authorAttributions": [
                            { "displayName": "Maria", "uri": "https://maps.google.com/contrib/1" }
                          ] },
                        { "name": "places/%1$s/photos/b" }
                      ]
                    }
                    """
                            .formatted(placeId));
        });

        mockMvc.perform(get("/places/" + placeId).header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos").doesNotExist());

        MvcResult result = mockMvc.perform(get("/places/" + placeId + "/photos")
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos.length()").value(2))
                .andExpect(jsonPath("$.photos[0].uri").value("https://lh3.googleusercontent.com/p/a"))
                .andExpect(jsonPath("$.photos[0].widthPx").value(4032))
                .andExpect(jsonPath("$.photos[0].authors[0].displayName").value("Maria"))
                .andExpect(jsonPath("$.photos[0].authors[0].uri").value("https://maps.google.com/contrib/1"))
                .andExpect(jsonPath("$.photos[1].uri").value("https://lh3.googleusercontent.com/p/b"))
                .andExpect(jsonPath("$.photos[1].authors").isEmpty())
                .andExpect(jsonPath("$.budgetExhausted").value(false))
                .andReturn();
        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain("places/" + placeId).doesNotContain("test-places-api-key");

        // One details call, reused from the cache, and one media call per photo.
        assertThat(UPSTREAM_CALLS).hasSize(3);
        assertThat(UPSTREAM_CALLS.get(1).uri())
                .isEqualTo("/v1/places/" + placeId + "/photos/a/media?maxWidthPx=800&skipHttpRedirect=true");
    }

    @Test
    void placePhotosThumbnailResolvesOnePhotoOnceAndServesRepeatsFromTheCache() throws Exception {
        String auth = bearerForNewUser();
        String placeId = "ChIJ-thumb-" + UUID.randomUUID();
        HANDLER.set(exchange -> {
            if (exchange.getRequestURI().getPath().endsWith("/media")) {
                sendJson(exchange, 200, "{\"photoUri\":\"https://lh3.googleusercontent.com/p/thumb\"}");
                return;
            }
            sendJson(
                    exchange,
                    200,
                    ("{\"id\":\"%1$s\",\"displayName\":{\"text\":\"Hotel\"},\"photos\":["
                                    + "{\"name\":\"places/%1$s/photos/a\"},"
                                    + "{\"name\":\"places/%1$s/photos/b\"}]}")
                            .formatted(placeId));
        });

        for (int view = 0; view < 2; view++) {
            mockMvc.perform(get("/places/" + placeId + "/photos")
                            .param("size", "thumbnail")
                            .param("limit", "1")
                            .header(HttpHeaders.AUTHORIZATION, auth))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.photos.length()").value(1))
                    .andExpect(jsonPath("$.photos[0].uri").value("https://lh3.googleusercontent.com/p/thumb"))
                    .andExpect(jsonPath("$.budgetExhausted").value(false));
        }

        // The second view is a cache hit: no details and no media request.
        assertThat(UPSTREAM_CALLS).hasSize(2);
        assertThat(UPSTREAM_CALLS.get(1).uri())
                .isEqualTo("/v1/places/" + placeId + "/photos/a/media?maxWidthPx=400&skipHttpRedirect=true");

        for (String bad : List.of("size=original", "limit=0", "limit=4")) {
            mockMvc.perform(get("/places/" + placeId + "/photos?" + bad).header(HttpHeaders.AUTHORIZATION, auth))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
        mockMvc.perform(get("/places/" + placeId + "/photos?limit=two").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));
    }

    @Test
    void placePhotosMapMissingPlacesAndFailingMedia() throws Exception {
        String auth = bearerForNewUser();

        HANDLER.set(exchange -> sendJson(exchange, 404, "{\"error\":{\"code\":404}}"));
        mockMvc.perform(get("/places/ChIJ-gone-" + UUID.randomUUID() + "/photos")
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PLACE_NOT_FOUND"));

        // A photo whose media is gone or failing is skipped; the rest still load.
        String placeId = "ChIJ-media-down-" + UUID.randomUUID();
        HANDLER.set(exchange -> {
            String path = exchange.getRequestURI().getPath();
            if (path.endsWith("/a/media")) {
                sendJson(exchange, 404, "{\"error\":{\"code\":404}}");
                return;
            }
            if (path.endsWith("/b/media")) {
                sendJson(exchange, 500, "{\"error\":{\"code\":500}}");
                return;
            }
            if (path.endsWith("/c/media")) {
                sendJson(exchange, 200, "{\"photoUri\":\"https://lh3.googleusercontent.com/p/c\"}");
                return;
            }
            sendJson(
                    exchange,
                    200,
                    ("{\"id\":\"%1$s\",\"displayName\":{\"text\":\"Hotel\"},\"photos\":["
                                    + "{\"name\":\"places/%1$s/photos/a\"},"
                                    + "{\"name\":\"places/%1$s/photos/b\"},"
                                    + "{\"name\":\"places/%1$s/photos/c\"}]}")
                            .formatted(placeId));
        });
        mockMvc.perform(get("/places/" + placeId + "/photos").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos.length()").value(1))
                .andExpect(jsonPath("$.photos[0].uri").value("https://lh3.googleusercontent.com/p/c"));

        mockMvc.perform(get("/places/invalid$place/photos").header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isBadRequest());
    }

    @Test
    void upstreamNotFoundErrorAndTimeoutMapToExpectedApiErrorsWithoutLeakingSecret() throws Exception {
        String auth = bearerForNewUser();

        HANDLER.set(exchange -> sendJson(exchange, 404, "{\"error\":{\"code\":404}}"));
        mockMvc.perform(get("/places/ChIJ-missing-" + UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("PLACE_NOT_FOUND"));

        HANDLER.set(exchange -> sendJson(exchange, 500, "{\"error\":{\"code\":500}}"));
        MvcResult unavailableResult = mockMvc.perform(post("/places/autocomplete")
                        .header(HttpHeaders.AUTHORIZATION, auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"input\":\"Porto\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("PLACES_UNAVAILABLE"))
                .andReturn();
        assertThat(unavailableResult.getResponse().getContentAsString())
                .doesNotContain("test-places-api-key");

        HANDLER.set(exchange -> {
            try {
                Thread.sleep(500);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            sendJson(exchange, 200, "{}");
        });
        mockMvc.perform(get("/places/ChIJ-slow-" + UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, auth))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.code").value("PLACES_TIMEOUT"));
    }

    @Test
    void openApiDocumentsPlacesEndpointsWithBearerSecurity() throws Exception {
        MvcResult result =
                mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn();

        JsonNode doc = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode autocomplete = doc.path("paths").path("/places/autocomplete").path("post");
        JsonNode details = doc.path("paths").path("/places/{placeId}").path("get");
        JsonNode photos = doc.path("paths").path("/places/{placeId}/photos").path("get");

        JsonNode textSearch = doc.path("paths").path("/places/search-text").path("post");
        JsonNode nearbySearch = doc.path("paths").path("/places/search-nearby").path("post");
        for (JsonNode op : List.of(autocomplete, details, photos, textSearch, nearbySearch)) {
            assertThat(op.isMissingNode()).isFalse();
            assertThat(op.path("tags").get(0).asString()).isEqualTo("Places");
            assertThat(op.path("security").get(0).has("bearerAuth")).isTrue();
        }
    }

    private String bearerForNewUser() {
        return "Bearer " + sessionTokenService.issue(newUser()).accessToken();
    }

    private AuthUser newUser() {
        String suffix = UUID.randomUUID().toString();
        return authUserRepository.upsertByGoogleIdentity(
                new GoogleIdentity("places-sub-" + suffix, "places-" + suffix + "@example.com", "Viajante", null));
    }

    private static void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    @FunctionalInterface
    private interface UpstreamHandler {
        void handle(HttpExchange exchange) throws IOException;
    }

    private record RecordedUpstreamCall(
            String method, String uri, String apiKey, String fieldMask, String body) {}
}
