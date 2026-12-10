package com.poente.api.places.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.poente.api.places.domain.GeoCircle;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceAutocompleteQuery;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceNotFoundException;
import com.poente.api.places.domain.PlacePhoto;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.shared.i18n.SupportedLocale;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.web.client.RestClient;

class GooglePlacesClientAdapterTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-11-26T12:00:00Z"), ZoneOffset.UTC);

    @ParameterizedTest
    @EnumSource(SupportedLocale.class)
    void autocompleteSendsMinimalFieldMaskApiKeyAndOptionalFilters(SupportedLocale locale) {
        RecordingTransport transport = new RecordingTransport((method, uri, body) -> {
            String json =
                    """
                    {
                      "suggestions": [
                        {
                          "placePrediction": {
                            "placeId": "ChIJ1",
                            "text": { "text": "Museu do Prado, Madri" },
                            "structuredFormat": {
                              "mainText": { "text": "Museu do Prado" },
                              "secondaryText": { "text": "Madri, Espanha" }
                            },
                            "types": ["museum", "tourist_attraction"]
                          }
                        },
                        {
                          "queryPrediction": { "text": { "text": "ignored" } }
                        }
                      ]
                    }
                    """;
            return jsonResponse(HttpStatus.OK, json);
        });

        GooglePlacesClientAdapter adapter = newAdapter("secret-places-key", transport);
        List<PlacePrediction> result = adapter.autocomplete(new PlaceAutocompleteQuery(
                "Museu",
                new GeoCircle(40.4138, -3.6921, 5000.0),
                List.of("museum"),
                "sess-1",
                locale));

        assertThat(result).hasSize(1);
        assertThat(result.get(0).placeId()).isEqualTo("ChIJ1");
        assertThat(result.get(0).mainText()).isEqualTo("Museu do Prado");
        assertThat(result.get(0).secondaryText()).isEqualTo("Madri, Espanha");
        assertThat(result.get(0).types()).containsExactly("museum", "tourist_attraction");

        RecordedRequest req = transport.requests.get(0);
        assertThat(req.method()).isEqualTo(HttpMethod.POST);
        assertThat(req.uri().toString()).isEqualTo("https://places.test/v1/places:autocomplete");
        assertThat(req.headers().getFirst(GooglePlacesClientAdapter.API_KEY_HEADER))
                .isEqualTo("secret-places-key");
        String fieldMask = req.headers().getFirst(GooglePlacesClientAdapter.FIELD_MASK_HEADER);
        assertThat(fieldMask)
                .isEqualTo(GooglePlacesClientAdapter.AUTOCOMPLETE_FIELD_MASK)
                .doesNotContain("*")
                .doesNotContain(" ");
        assertThat(req.body())
                .contains("\"input\":\"Museu\"")
                .contains("\"languageCode\":\"%s\"".formatted(locale.code()))
                .contains("\"sessionToken\":\"sess-1\"")
                .contains("\"includedPrimaryTypes\":[\"museum\"]")
                .contains("\"radius\":5000.0");
    }

    @ParameterizedTest
    @EnumSource(SupportedLocale.class)
    void getPlaceDetailsNormalizesFieldsAndUsesCacheOnRepeatCalls(SupportedLocale locale) {
        RecordingTransport transport = new RecordingTransport((method, uri, body) -> {
            String json =
                    """
                    {
                      "id": "ChIJ1",
                      "displayName": { "text": "Museu Nacional do Prado", "languageCode": "pt-BR" },
                      "formattedAddress": "C. de Ruiz de Alarcón, 23, Madrid",
                      "location": { "latitude": 40.4137818, "longitude": -3.6921271 },
                      "primaryType": "museum",
                      "types": ["museum", "tourist_attraction"],
                      "rating": 4.8,
                      "userRatingCount": 112400,
                      "regularOpeningHours": {
                        "weekdayDescriptions": ["segunda-feira: 10:00 – 20:00"]
                      },
                      "priceLevel": "PRICE_LEVEL_MODERATE",
                      "priceRange": {
                        "startPrice": { "currencyCode": "EUR", "units": "15", "nanos": 500000000 },
                        "endPrice": { "currencyCode": "EUR", "units": "30", "nanos": 0 }
                      },
                      "websiteUri": "https://www.museodelprado.es",
                      "internationalPhoneNumber": "+34 913 30 28 00",
                      "googleMapsUri": "https://maps.google.com/?cid=1"
                    }
                    """;
            return jsonResponse(HttpStatus.OK, json);
        });

        GooglePlacesClientAdapter adapter = newAdapter("secret-places-key", transport);

        Place first = adapter.getPlaceDetails(new PlaceDetailsQuery("ChIJ1", "sess-1", locale));
        Place second = adapter.getPlaceDetails(new PlaceDetailsQuery("ChIJ1", "sess-2", locale));

        assertThat(transport.requests).hasSize(1);
        assertThat(first).isEqualTo(second);
        assertThat(first.placeId()).isEqualTo("ChIJ1");
        assertThat(first.displayName()).isEqualTo("Museu Nacional do Prado");
        assertThat(first.latitude()).isEqualTo(40.4137818);
        assertThat(first.longitude()).isEqualTo(-3.6921271);
        assertThat(first.weekdayDescriptions()).containsExactly("segunda-feira: 10:00 – 20:00");
        assertThat(first.priceRange().startPrice().currencyCode()).isEqualTo("EUR");
        assertThat(first.priceRange().startPrice().amount()).isEqualByComparingTo(new BigDecimal("15.5"));
        assertThat(first.priceRange().endPrice().amount()).isEqualByComparingTo(new BigDecimal("30"));

        RecordedRequest req = transport.requests.get(0);
        assertThat(req.method()).isEqualTo(HttpMethod.GET);
        assertThat(req.uri().toString())
                .isEqualTo("https://places.test/v1/places/ChIJ1?languageCode=%s&sessionToken=sess-1".formatted(locale.code()));
        String fieldMask = req.headers().getFirst(GooglePlacesClientAdapter.FIELD_MASK_HEADER);
        assertThat(fieldMask)
                .isEqualTo(GooglePlacesClientAdapter.PLACE_DETAILS_FIELD_MASK)
                .doesNotContain("*")
                .doesNotContain(" ");
    }

    @Test
    void getPlaceDetailsKeepsAtMostThreePhotosWithAuthorCredit() {
        RecordingTransport transport = new RecordingTransport((method, uri, body) -> jsonResponse(
                HttpStatus.OK,
                """
                {
                  "id": "ChIJ1",
                  "displayName": { "text": "Hotel Sandton" },
                  "photos": [
                    { "name": "places/ChIJ1/photos/a", "widthPx": 4032, "heightPx": 3024,
                      "authorAttributions": [
                        { "displayName": " Maria ", "uri": "https://maps.google.com/contrib/1" },
                        { "displayName": " " }
                      ] },
                    { "name": " ", "widthPx": 10 },
                    { "name": "places/ChIJ1/photos/{x}/../media" },
                    { "name": "places/ChIJ1/photos/b" },
                    { "name": "places/ChIJ1/photos/c" },
                    { "name": "places/ChIJ1/photos/d" }
                  ]
                }
                """));

        Place place = newAdapter("k", transport).getPlaceDetails(new PlaceDetailsQuery("ChIJ1", null));

        assertThat(place.photos())
                .extracting(PlacePhoto::name)
                .containsExactly("places/ChIJ1/photos/a", "places/ChIJ1/photos/b", "places/ChIJ1/photos/c");
        assertThat(place.photos().getFirst().widthPx()).isEqualTo(4032);
        assertThat(place.photos().getFirst().authors())
                .containsExactly(new PlacePhoto.Author("Maria", "https://maps.google.com/contrib/1"));
        assertThat(GooglePlacesClientAdapter.PLACE_DETAILS_FIELD_MASK).contains(",photos");
    }

    @Test
    void photoUriAsksForTheUrlInsteadOfTheRedirect() {
        RecordingTransport transport = new RecordingTransport((method, uri, body) -> jsonResponse(
                HttpStatus.OK,
                "{\"name\":\"places/ChIJ1/photos/a/media\",\"photoUri\":\"https://lh3.googleusercontent.com/p/x\"}"));

        String uri = newAdapter("secret-places-key", transport).photoUri("places/ChIJ1/photos/a", 800);

        assertThat(uri).isEqualTo("https://lh3.googleusercontent.com/p/x");
        RecordedRequest req = transport.requests.get(0);
        assertThat(req.method()).isEqualTo(HttpMethod.GET);
        assertThat(req.uri().toString())
                .isEqualTo("https://places.test/v1/places/ChIJ1/photos/a/media?maxWidthPx=800&skipHttpRedirect=true");
        assertThat(req.headers().getFirst(GooglePlacesClientAdapter.API_KEY_HEADER))
                .isEqualTo("secret-places-key");
    }

    @Test
    void photoUriRejectsEmptyOrInsecurePayloadsAndMapsErrors() {
        assertThatThrownBy(() -> newAdapter(
                                "k", new RecordingTransport((m, u, b) -> jsonResponse(HttpStatus.OK, "{}")))
                        .photoUri("places/ChIJ1/photos/a", 800))
                .isInstanceOf(PlacesUnavailableException.class);
        assertThatThrownBy(() -> newAdapter(
                                "k",
                                new RecordingTransport((m, u, b) ->
                                        jsonResponse(HttpStatus.OK, "{\"photoUri\":\"http://x\"}")))
                        .photoUri("places/ChIJ1/photos/a", 800))
                .isInstanceOf(PlacesUnavailableException.class);
        assertThatThrownBy(() -> newAdapter(
                                "k",
                                new RecordingTransport((m, u, b) ->
                                        jsonResponse(HttpStatus.NOT_FOUND, "{\"error\":{}}")))
                        .photoUri("places/ChIJ1/photos/a", 800))
                .isInstanceOf(PlacesUnavailableException.class);
        RecordingTransport noKey =
                new RecordingTransport((m, u, b) -> jsonResponse(HttpStatus.OK, "{}"));
        assertThatThrownBy(() -> newAdapter(" ", noKey).photoUri("places/ChIJ1/photos/a", 800))
                .isInstanceOf(PlacesUnavailableException.class);
        assertThat(noKey.requests).isEmpty();
    }

    @Test
    void rejectsMissingApiKeyWithoutOutboundCall() {
        RecordingTransport transport =
                new RecordingTransport((method, uri, body) -> jsonResponse(HttpStatus.OK, "{}"));
        GooglePlacesClientAdapter adapter = newAdapter("   ", transport);

        assertThatThrownBy(() -> adapter.autocomplete(new PlaceAutocompleteQuery("Praia", null, null, null)))
                .isInstanceOf(PlacesUnavailableException.class);
        assertThatThrownBy(() -> adapter.getPlaceDetails(new PlaceDetailsQuery("ChIJ1", null)))
                .isInstanceOf(PlacesUnavailableException.class);
        assertThat(transport.requests).isEmpty();
    }

    @Test
    void mapsUpstreamErrorsAndTimeouts() {
        GooglePlacesClientAdapter notFoundAdapter = newAdapter(
                "k",
                new RecordingTransport((m, u, b) -> jsonResponse(HttpStatus.NOT_FOUND, "{\"error\":{}}")));
        assertThatThrownBy(() -> notFoundAdapter.getPlaceDetails(new PlaceDetailsQuery("ChIJ404", null)))
                .isInstanceOf(PlaceNotFoundException.class);

        GooglePlacesClientAdapter rateLimitedAdapter = newAdapter(
                "k",
                new RecordingTransport((m, u, b) -> jsonResponse(HttpStatus.TOO_MANY_REQUESTS, "{}")));
        assertThatThrownBy(() -> rateLimitedAdapter.autocomplete(
                        new PlaceAutocompleteQuery("Praia", null, null, null)))
                .isInstanceOf(PlacesUnavailableException.class);

        GooglePlacesClientAdapter timeoutAdapter = newAdapter(
                "k",
                new RecordingTransport((m, u, b) -> {
                    throw new SocketTimeoutException("read timed out");
                }));
        assertThatThrownBy(() -> timeoutAdapter.getPlaceDetails(new PlaceDetailsQuery("ChIJT", null)))
                .isInstanceOf(PlacesTimeoutException.class);

        assertThatThrownBy(() -> timeoutAdapter.searchText(new PlaceTextSearchQuery("Praia", null, null)))
                .isInstanceOf(PlacesTimeoutException.class);

        GooglePlacesClientAdapter ioFailureAdapter = newAdapter(
                "k",
                new RecordingTransport((m, u, b) -> {
                    throw new IOException("connection refused");
                }));
        assertThatThrownBy(() -> ioFailureAdapter.autocomplete(
                        new PlaceAutocompleteQuery("Praia", null, null, null)))
                .isInstanceOf(PlacesUnavailableException.class);
    }

    private static GooglePlacesClientAdapter newAdapter(String apiKey, RecordingTransport transport) {
        RestClient restClient = RestClient.builder()
                .baseUrl("https://places.test/v1")
                .requestFactory(transport)
                .build();
        return new GooglePlacesClientAdapter(
                restClient,
                apiKey,
                new BoundedTtlCache<>(100, Duration.ofMinutes(15), FIXED_CLOCK));
    }

    private static MockClientHttpResponse jsonResponse(HttpStatus status, String body) {
        MockClientHttpResponse response =
                new MockClientHttpResponse(body.getBytes(StandardCharsets.UTF_8), status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        return response;
    }

    @FunctionalInterface
    private interface TransportResponder {
        MockClientHttpResponse respond(HttpMethod method, URI uri, String body) throws IOException;
    }

    private record RecordedRequest(HttpMethod method, URI uri, HttpHeaders headers, String body) {}

    private static final class RecordingTransport implements ClientHttpRequestFactory {
        private final TransportResponder responder;
        private final List<RecordedRequest> requests = new ArrayList<>();

        private RecordingTransport(TransportResponder responder) {
            this.responder = responder;
        }

        @Override
        public org.springframework.http.client.ClientHttpRequest createRequest(
                URI uri, HttpMethod httpMethod) {
            return new MockClientHttpRequest(httpMethod, uri) {
                @Override
                protected org.springframework.http.client.ClientHttpResponse executeInternal()
                        throws IOException {
                    String body = getBodyAsString(StandardCharsets.UTF_8);
                    requests.add(new RecordedRequest(httpMethod, uri, getHeaders(), body));
                    return responder.respond(httpMethod, uri, body);
                }
            };
        }
    }
}
