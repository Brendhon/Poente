package com.poente.api.places.infrastructure.web;

import com.poente.api.places.application.AutocompletePlacesUseCase;
import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.GetPlacePhotosUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlacePhotosQuery;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.shared.security.AuthPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/places")
@Tag(name = "Places", description = "Server-side Google Places v1 search and place details")
public class PlacesController {

    private final AutocompletePlacesUseCase autocompletePlacesUseCase;
    private final GetPlaceDetailsUseCase getPlaceDetailsUseCase;

    private final SearchPlacesUseCase searchPlacesUseCase;
    private final GetPlacePhotosUseCase getPlacePhotosUseCase;

    public PlacesController(
            AutocompletePlacesUseCase autocompletePlacesUseCase,
            GetPlaceDetailsUseCase getPlaceDetailsUseCase,
            SearchPlacesUseCase searchPlacesUseCase,
            GetPlacePhotosUseCase getPlacePhotosUseCase) {
        this.autocompletePlacesUseCase = autocompletePlacesUseCase;
        this.getPlaceDetailsUseCase = getPlaceDetailsUseCase;
        this.searchPlacesUseCase = searchPlacesUseCase;
        this.getPlacePhotosUseCase = getPlacePhotosUseCase;
    }

    @PostMapping("/autocomplete")
    @Operation(summary = "Autocomplete places via Google Places API v1")
    public PlaceAutocompleteResponse autocomplete(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
            @Valid @RequestBody PlaceAutocompleteRequest request) {
        List<PlacePrediction> predictions =
                autocompletePlacesUseCase.execute(principal, request.toQuery(), acceptLanguage);
        return PlaceAutocompleteResponse.from(predictions);
    }

    @PostMapping("/search-text")
    @Operation(summary = "Search for places by text via Google Places API v1")
    public PlaceSearchResponse searchText(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
            @Valid @RequestBody PlaceTextSearchRequest request) {
        return PlaceSearchResponse.from(searchPlacesUseCase.searchText(principal, request.toQuery(), acceptLanguage));
    }

    @PostMapping("/search-nearby")
    @Operation(summary = "Search for places within a circle via Google Places API v1")
    public PlaceSearchResponse searchNearby(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
            @Valid @RequestBody PlaceNearbySearchRequest request) {
        return PlaceSearchResponse.from(searchPlacesUseCase.searchNearby(principal, request.toQuery(), acceptLanguage));
    }

    @GetMapping("/{placeId}")
    @Operation(summary = "Fetch normalized place details by Google Place ID")
    public PlaceDetailsResponse getPlaceDetails(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
            @Parameter(description = "Google Place ID", example = "ChIJIQBpAG2ahYAR_6128GcTUEo")
                    @PathVariable
                    String placeId,
            @Parameter(
                            description = "Optional session token closing an autocomplete session",
                            example = "8f6d2c1e-7c7e-4b3b-8a6b-2c2e8a7f1a11")
                    @RequestParam(required = false)
                    String sessionToken) {
        Place place =
                getPlaceDetailsUseCase.execute(principal, new PlaceDetailsQuery(placeId, sessionToken), acceptLanguage);
        return PlaceDetailsResponse.from(place);
    }

    @GetMapping("/{placeId}/photos")
    @Operation(
            summary = "Fetch up to three place photos as short-lived image URLs",
            description = "Each photo carries the author credit the provider requires next to it. "
                    + "Once the monthly photo budget is used up, the list stops short and "
                    + "budgetExhausted is true.")
    public PlacePhotosResponse getPlacePhotos(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage,
            @Parameter(description = "Google Place ID", example = "ChIJIQBpAG2ahYAR_6128GcTUEo")
                    @PathVariable
                    String placeId,
            @Parameter(
                            description = "Image size: thumbnail (about 400 px wide) or gallery (800 px)",
                            schema = @Schema(allowableValues = {"thumbnail", "gallery"}, defaultValue = "gallery"))
                    @RequestParam(required = false)
                    String size,
            @Parameter(
                            description = "Most photos to return",
                            schema = @Schema(minimum = "1", maximum = "3", defaultValue = "3"))
                    @RequestParam(required = false)
                    Integer limit) {
        return PlacePhotosResponse.from(
                getPlacePhotosUseCase.execute(principal, PlacePhotosQuery.of(placeId, size, limit), acceptLanguage));
    }
}
