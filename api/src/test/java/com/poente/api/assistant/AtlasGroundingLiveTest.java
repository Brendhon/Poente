package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import com.google.genai.Client;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import com.google.genai.types.GoogleMaps;
import com.google.genai.types.GoogleSearch;
import com.google.genai.types.GroundingChunk;
import com.google.genai.types.GroundingMetadata;
import com.google.genai.types.LatLng;
import com.google.genai.types.RetrievalConfig;
import com.google.genai.types.ThinkingConfig;
import com.google.genai.types.Tool;
import com.google.genai.types.ToolConfig;
import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/**
 * Exploratory comparison of Gemini grounding (Google Search, Google Maps) against the Places API
 * for itinerary discovery. Calls the SDK directly; production code is not involved.
 */
@EnabledIfSystemProperty(named = "atlas.grounding", matches = "true")
@SpringBootTest(
        properties = {
            "app.gemini.api-key=${GEMINI_API_KEY}",
            "app.places.api-key=${GOOGLE_PLACES_API_KEY}"
        })
@ActiveProfiles("test")
class AtlasGroundingLiveTest {
    @Autowired SearchPlacesUseCase searchPlaces;
    @Autowired GetPlaceDetailsUseCase placeDetails;

    @Value("${app.gemini.api-key}")
    String key;

    private enum Mode {
        NONE,
        SEARCH,
        MAPS,
        MAPS_PT_LANGUAGE
    }

    private static final Map<String, String> PROMPTS =
            Map.of(
                    "pt",
                    "Vou para Recife de 12 a 15 de abril de 2027 e não conheço nada da cidade."
                            + " Sugira 6 passeios ou atrações reais, com o nome exato de cada"
                            + " lugar e uma frase sobre cada um.",
                    "en",
                    "I am visiting Recife, Brazil from April 12 to 15, 2027 and know nothing"
                            + " about the city. Suggest 6 real tours or attractions with the exact"
                            + " name of each place and one sentence about each.");
    private static final Map<String, Object> PLACES_SCHEMA =
            Map.of(
                    "type",
                    "object",
                    "properties",
                    Map.of(
                            "places",
                            Map.of(
                                    "type",
                                    "array",
                                    "items",
                                    Map.of(
                                            "type",
                                            "object",
                                            "properties",
                                            Map.of("name", Map.of("type", "string")),
                                            "required",
                                            List.of("name")))),
                    "required",
                    List.of("places"));

    @Test
    void compareGroundingSources() {
        var principal = new AuthPrincipal(UUID.randomUUID(), "grounding@example.com", "Teste");
        var places =
                searchPlaces.searchText(
                        principal, new PlaceTextSearchQuery("pontos turísticos em Recife", null, null));
        System.out.println(
                "GROUNDING_PLACES_API count="
                        + places.size()
                        + " names="
                        + places.stream().map(p -> p.displayName()).toList());

        int ok = 0;
        try (var client = Client.builder().apiKey(key).build()) {
            for (String model : List.of("gemini-3.5-flash-lite", "gemini-3.8-flash")) {
                String level = model.equals("gemini-3.8-flash") ? "LOW" : "";
                for (Mode mode : Mode.values()) {
                    for (String lang : List.of("pt", "en")) {
                        if (mode == Mode.MAPS_PT_LANGUAGE && lang.equals("en")) continue;
                        ok += run(client, principal, model, level, mode, lang, false) ? 1 : 0;
                    }
                }
                for (Mode mode : List.of(Mode.SEARCH, Mode.MAPS)) {
                    ok += run(client, principal, model, level, mode, "pt", true) ? 1 : 0;
                }
            }
        }
        assertThat(ok).isPositive();
    }

    private boolean run(
            Client client,
            AuthPrincipal principal,
            String model,
            String level,
            Mode mode,
            String lang,
            boolean schema) {
        var config = GenerateContentConfig.builder().maxOutputTokens(4096);
        if (!level.isBlank()) config.thinkingConfig(ThinkingConfig.builder().thinkingLevel(level));
        switch (mode) {
            case NONE -> {}
            case SEARCH -> config.tools(Tool.builder().googleSearch(GoogleSearch.builder()));
            case MAPS, MAPS_PT_LANGUAGE -> {
                config.tools(Tool.builder().googleMaps(GoogleMaps.builder()));
                var retrieval =
                        RetrievalConfig.builder()
                                .latLng(LatLng.builder().latitude(-8.0476).longitude(-34.877));
                if (mode == Mode.MAPS_PT_LANGUAGE) retrieval.languageCode("pt-BR");
                config.toolConfig(ToolConfig.builder().retrievalConfig(retrieval));
            }
        }
        if (schema) config.responseMimeType("application/json").responseJsonSchema(PLACES_SCHEMA);
        String label =
                "model=%s level=%s mode=%s lang=%s schema=%s"
                        .formatted(model, level.isBlank() ? "default" : level, mode, lang, schema);
        long start = System.nanoTime();
        GenerateContentResponse response;
        try {
            response = client.models.generateContent(model, PROMPTS.get(lang), config.build());
        } catch (RuntimeException ex) {
            String message = String.valueOf(ex.getMessage()).replaceAll("key=[^&\\s]+", "key=***");
            System.out.printf(
                    "GROUNDING %s status=ERROR latencyMs=%d error=%s: %s%n",
                    label,
                    (System.nanoTime() - start) / 1_000_000,
                    ex.getClass().getSimpleName(),
                    message.substring(0, Math.min(300, message.length())).replace("\n", " "));
            return false;
        }
        long latency = (System.nanoTime() - start) / 1_000_000;
        var usage = response.usageMetadata();
        var grounding =
                response.candidates()
                        .flatMap(c -> c.isEmpty() ? java.util.Optional.empty() : c.getFirst().groundingMetadata());
        var queries = grounding.flatMap(GroundingMetadata::webSearchQueries).orElse(List.of());
        var chunks = grounding.flatMap(GroundingMetadata::groundingChunks).orElse(List.of());
        var mapsIds =
                chunks.stream()
                        .map(GroundingChunk::maps)
                        .flatMap(java.util.Optional::stream)
                        .map(m -> m.placeId().orElse(""))
                        .filter(id -> !id.isBlank())
                        .map(id -> id.replaceFirst("^places/", ""))
                        .distinct()
                        .toList();
        var sources =
                chunks.stream()
                        .map(
                                c ->
                                        c.maps()
                                                .flatMap(m -> m.title())
                                                .or(() -> c.web().flatMap(w -> w.title()))
                                                .orElse("?"))
                        .distinct()
                        .toList();
        int resolved = 0;
        for (String id : mapsIds) {
            try {
                placeDetails.execute(principal, new PlaceDetailsQuery(id, null));
                resolved++;
            } catch (RuntimeException ignored) {
                // Counted as unresolved.
            }
        }
        String text = String.valueOf(response.text());
        System.out.printf(
                "GROUNDING %s status=OK latencyMs=%d in=%s out=%s thought=%s toolIn=%s"
                        + " queries=%d chunks=%d mapsIds=%d resolved=%d sources=%s%n",
                label,
                latency,
                usage.flatMap(u -> u.promptTokenCount()).orElse(null),
                usage.flatMap(u -> u.candidatesTokenCount()).orElse(null),
                usage.flatMap(u -> u.thoughtsTokenCount()).orElse(null),
                usage.flatMap(u -> u.toolUsePromptTokenCount()).orElse(null),
                queries.size(),
                chunks.size(),
                mapsIds.size(),
                resolved,
                sources);
        System.out.printf(
                "GROUNDING_TEXT %s text=%s%n",
                label,
                text.substring(0, Math.min(900, text.length())).replace("\n", "\\n"));
        return true;
    }
}
