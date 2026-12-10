package com.poente.api.places.infrastructure.client;

import com.poente.api.places.domain.GeoCircle;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceAutocompleteQuery;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceNearbySearchQuery;
import com.poente.api.places.domain.PlaceNotFoundException;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.places.infrastructure.client.GooglePlacesWireModels.AutocompleteWireResponse;
import com.poente.api.places.infrastructure.client.GooglePlacesWireModels.PhotoMediaWire;
import com.poente.api.places.infrastructure.client.GooglePlacesWireModels.PlaceDetailsWireResponse;
import com.poente.api.places.infrastructure.client.GooglePlacesWireModels.SearchWireResponse;
import com.poente.api.shared.i18n.SupportedLocale;
import java.net.SocketTimeoutException;
import java.net.http.HttpClient;
import java.net.http.HttpTimeoutException;
import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.TimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/** Outbound HTTP adapter for Google Places API v1 with explicit field masks and details cache. */
@Component
public class GooglePlacesClientAdapter implements PlacesGateway {

    private static final Logger log = LoggerFactory.getLogger(GooglePlacesClientAdapter.class);

    static final String API_KEY_HEADER = "X-Goog-Api-Key";
    static final String FIELD_MASK_HEADER = "X-Goog-FieldMask";
    static final String AUTOCOMPLETE_FIELD_MASK =
            "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,"
                    + "suggestions.placePrediction.structuredFormat.mainText.text,"
                    + "suggestions.placePrediction.structuredFormat.secondaryText.text,"
                    + "suggestions.placePrediction.types";
    private static final int SEARCH_RESULT_LIMIT = 10;
    static final String SEARCH_FIELD_MASK = "places.id,places.displayName.text,places.formattedAddress";
    static final String PLACE_DETAILS_FIELD_MASK =
            "id,displayName.text,formattedAddress,location,primaryType,types,rating,userRatingCount,"
                    + "regularOpeningHours.weekdayDescriptions,priceLevel,priceRange,websiteUri,"
                    + "internationalPhoneNumber,googleMapsUri,photos";

    private final RestClient restClient;
    private final String apiKey;
    private final BoundedTtlCache<DetailsCacheKey, Place> detailsCache;

    record DetailsCacheKey(String placeId, SupportedLocale locale) {}

    @Autowired
    public GooglePlacesClientAdapter(
            @Value("${app.places.base-url:https://places.googleapis.com/v1}") String baseUrl,
            @Value("${app.places.api-key:}") String apiKey,
            @Value("${app.places.timeout:PT5S}") Duration timeout,
            @Value("${app.places.details-cache-ttl:PT15M}") Duration cacheTtl,
            @Value("${app.places.details-cache-max-size:500}") int cacheMaxSize,
            Clock clock) {
        this(
                buildRestClient(baseUrl, timeout),
                apiKey,
                new BoundedTtlCache<>(cacheMaxSize, cacheTtl, clock));
    }

    GooglePlacesClientAdapter(
            RestClient restClient, String apiKey, BoundedTtlCache<DetailsCacheKey, Place> detailsCache) {
        this.restClient = Objects.requireNonNull(restClient, "restClient is required");
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.detailsCache = Objects.requireNonNull(detailsCache, "detailsCache is required");
    }

    @Override
    public List<PlacePrediction> autocomplete(PlaceAutocompleteQuery query) {
        Objects.requireNonNull(query, "query is required");
        String configuredKey = requireApiKey();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("input", query.input());
        body.put("languageCode", query.locale().code());
        if (query.locationBias() != null) {
            body.put("locationBias", wireCircle(query.locationBias()));
        }
        if (!query.includedPrimaryTypes().isEmpty()) {
            body.put("includedPrimaryTypes", query.includedPrimaryTypes());
        }
        if (query.sessionToken() != null) {
            body.put("sessionToken", query.sessionToken());
        }

        try {
            AutocompleteWireResponse response = restClient
                    .post()
                    .uri("/places:autocomplete")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header(API_KEY_HEADER, configuredKey)
                    .header(FIELD_MASK_HEADER, AUTOCOMPLETE_FIELD_MASK)
                    .body(body)
                    .retrieve()
                    .body(AutocompleteWireResponse.class);
            if (response == null || response.suggestions() == null) {
                return List.of();
            }
            return response.suggestions().stream()
                    .filter(Objects::nonNull)
                    .map(GooglePlacesWireModels.SuggestionWire::placePrediction)
                    .filter(Objects::nonNull)
                    .map(GooglePlacesWireModels.PlacePredictionWire::toDomain)
                    .filter(Objects::nonNull)
                    .toList();
        } catch (RestClientResponseException ex) {
            throw mapHttpError(ex, false);
        } catch (RestClientException ex) {
            throw mapTransportError(ex);
        }
    }

    @Override
    public List<PlaceSearchResult> searchText(PlaceTextSearchQuery query) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("textQuery", query.textQuery());
        body.put("pageSize", SEARCH_RESULT_LIMIT);
        if (query.locationBias() != null) {
            body.put("locationBias", wireCircle(query.locationBias()));
        }
        if (query.includedType() != null) {
            body.put("includedType", query.includedType());
        }
        return search("/places:searchText", body, query.locale());
    }

    @Override
    public List<PlaceSearchResult> searchNearby(PlaceNearbySearchQuery query) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("locationRestriction", wireCircle(query.locationRestriction()));
        body.put("rankPreference", query.rankPreference().name());
        body.put("maxResultCount", SEARCH_RESULT_LIMIT);
        if (!query.includedPrimaryTypes().isEmpty()) {
            body.put("includedPrimaryTypes", query.includedPrimaryTypes());
        }
        return search("/places:searchNearby", body, query.locale());
    }

    private List<PlaceSearchResult> search(String path, Map<String, Object> body, SupportedLocale locale) {
        body.put("languageCode", locale.code());
        String configuredKey = requireApiKey();

        try {
            SearchWireResponse response = restClient
                    .post()
                    .uri(path)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header(API_KEY_HEADER, configuredKey)
                    .header(FIELD_MASK_HEADER, SEARCH_FIELD_MASK)
                    .body(body)
                    .retrieve()
                    .body(SearchWireResponse.class);
            if (response == null || response.places() == null) {
                return List.of();
            }
            return response.places().stream()
                    .filter(Objects::nonNull)
                    .map(GooglePlacesWireModels.SearchPlaceWire::toDomain)
                    .filter(Objects::nonNull)
                    .limit(SEARCH_RESULT_LIMIT)
                    .toList();
        } catch (RestClientResponseException ex) {
            throw mapHttpError(ex, false);
        } catch (RestClientException ex) {
            throw mapTransportError(ex);
        }
    }

    private static Map<String, Object> wireCircle(GeoCircle circle) {
        return Map.of("circle", Map.of(
                "center", Map.of("latitude", circle.latitude(), "longitude", circle.longitude()),
                "radius", circle.radiusMeters()));
    }

    @Override
    public Place getPlaceDetails(PlaceDetailsQuery query) {
        Objects.requireNonNull(query, "query is required");
        String configuredKey = requireApiKey();

        var cacheKey = new DetailsCacheKey(query.placeId(), query.locale());
        Optional<Place> cached = detailsCache.get(cacheKey);
        if (cached.isPresent()) {
            return cached.get();
        }

        try {
            PlaceDetailsWireResponse response = restClient
                    .get()
                    .uri(uriBuilder -> {
                        var builder = uriBuilder
                                .path("/places/{placeId}")
                                .queryParam("languageCode", query.locale().code());
                        if (query.sessionToken() != null) {
                            builder.queryParam("sessionToken", query.sessionToken());
                        }
                        return builder.build(query.placeId());
                    })
                    .header(API_KEY_HEADER, configuredKey)
                    .header(FIELD_MASK_HEADER, PLACE_DETAILS_FIELD_MASK)
                    .retrieve()
                    .body(PlaceDetailsWireResponse.class);

            if (response == null) {
                throw new PlacesUnavailableException("Google Places returned an empty place payload");
            }
            Place normalized = response.toDomain(query.placeId());
            if (normalized == null) {
                throw new PlacesUnavailableException(
                        "Google Places returned an incomplete place payload");
            }
            detailsCache.put(cacheKey, normalized);
            return normalized;
        } catch (RestClientResponseException ex) {
            throw mapHttpError(ex, true);
        } catch (RestClientException ex) {
            throw mapTransportError(ex);
        }
    }

    @Override
    public String photoUri(String photoName, int maxWidthPx) {
        Objects.requireNonNull(photoName, "photoName is required");
        String configuredKey = requireApiKey();
        try {
            PhotoMediaWire response = restClient
                    .get()
                    // The name comes from place details ("places/{id}/photos/{ref}"); its slashes
                    // are path segments, so it is not encoded as one variable.
                    .uri(uriBuilder -> uriBuilder
                            .path("/" + photoName + "/media")
                            .queryParam("maxWidthPx", maxWidthPx)
                            .queryParam("skipHttpRedirect", true)
                            .build())
                    .header(API_KEY_HEADER, configuredKey)
                    .retrieve()
                    .body(PhotoMediaWire.class);
            String uri = response == null ? null : response.photoUri();
            if (uri == null || !uri.startsWith("https://")) {
                throw new PlacesUnavailableException("Google Places returned an empty photo payload");
            }
            return uri;
        } catch (RestClientResponseException ex) {
            // A missing photo is not a missing place.
            throw mapHttpError(ex, false);
        } catch (RestClientException ex) {
            throw mapTransportError(ex);
        }
    }

    private String requireApiKey() {
        if (apiKey.isEmpty()) {
            throw new PlacesUnavailableException("Google Places API key is not configured");
        }
        return apiKey;
    }

    private RuntimeException mapHttpError(RestClientResponseException ex, boolean allowNotFound) {
        int statusCode = ex.getStatusCode().value();
        if (allowNotFound && statusCode == 404) {
            return new PlaceNotFoundException("Place not found");
        }
        log.warn("Google Places upstream returned HTTP {}", statusCode);
        return new PlacesUnavailableException("Google Places upstream request failed", ex);
    }

    private RuntimeException mapTransportError(RestClientException ex) {
        if (hasTimeoutCause(ex)) {
            log.warn("Google Places upstream request timed out");
            return new PlacesTimeoutException("Google Places request timed out", ex);
        }
        if (ex instanceof ResourceAccessException) {
            log.warn("Google Places upstream is unreachable: {}", ex.getClass().getSimpleName());
        } else {
            log.warn("Google Places client error: {}", ex.getClass().getSimpleName());
        }
        return new PlacesUnavailableException("Google Places service is unavailable", ex);
    }

    private static boolean hasTimeoutCause(Throwable ex) {
        Throwable cursor = ex;
        while (cursor != null) {
            if (cursor instanceof SocketTimeoutException
                    || cursor instanceof HttpTimeoutException
                    || cursor instanceof TimeoutException) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }

    private static RestClient buildRestClient(String baseUrl, Duration timeout) {
        String normalizedBaseUrl = baseUrl == null ? "" : baseUrl.trim();
        if (normalizedBaseUrl.isEmpty()) {
            throw new IllegalArgumentException("app.places.base-url must not be blank");
        }
        Duration effectiveTimeout =
                (timeout == null || timeout.isNegative() || timeout.isZero())
                        ? Duration.ofSeconds(5)
                        : timeout;
        HttpClient httpClient =
                HttpClient.newBuilder().connectTimeout(effectiveTimeout).build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(effectiveTimeout);
        return RestClient.builder()
                .baseUrl(normalizedBaseUrl)
                .requestFactory(requestFactory)
                .build();
    }
}
