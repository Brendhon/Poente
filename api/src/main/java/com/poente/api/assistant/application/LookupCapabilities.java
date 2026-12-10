package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasLanguage.text;
import static com.poente.api.assistant.application.AtlasRecords.id;

import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.application.AtlasActions.PreviousPlace;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.*;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.GetActivityUseCase;
import com.poente.api.trips.application.ListPreviousPlacesUseCase;
import com.poente.api.trips.domain.PreviousPlaces;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class LookupCapabilities implements CapabilityHandler {
    private final GetActivityUseCase activity;
    private final SearchPlacesUseCase places;
    private final ListPreviousPlacesUseCase previousPlaces;
    private final AiProvider ai;
    private final LodgingCapabilities lodging;

    LookupCapabilities(
            GetActivityUseCase activity,
            SearchPlacesUseCase places,
            ListPreviousPlacesUseCase previousPlaces,
            AiProvider ai, LodgingCapabilities lodging) {
        this.activity = activity;
        this.places = places;
        this.previousPlaces = previousPlaces;
        this.ai = ai;
        this.lodging = lodging;
    }

    Object read(AuthPrincipal p, UUID t, Command c, SupportedLocale locale) {
        var a = c.args();
        return switch (c.action()) {
            case placesText -> {
                try {
                    yield places.searchText(
                            p,
                            new PlaceTextSearchQuery(
                                    a.required("textQuery").asString(), null, null));
                } catch (PlacesUnavailableException | PlacesTimeoutException unavailable) {
                    yield Map.of("unavailable", text(locale, "A busca de locais no Google Places está indisponível agora.",
                            "Google Places search is currently unavailable."));
                }
            }
            case lodgingSearch -> lodging.search(p, t, a, locale);
            case lodgingPriceTrends -> lodging.priceTrends(p, t, a, locale);
            case webSearch -> {
                String query = a.required("query").asString().strip();
                if (query.isEmpty() || query.length() > 300) throw new IllegalArgumentException();
                try {
                    yield ai.search(query, locale);
                } catch (ConversationFailure unavailable) {
                    yield Map.of("summary", text(locale, "A busca na web está indisponível agora.", "Web search is currently unavailable."));
                }
            }
            case placesNearby -> {
                var anchor = activity.execute(p, t, id(a)).place();
                if (anchor == null || anchor.latitude() == null)
                    throw new IllegalArgumentException();
                try {
                    yield places.searchNearby(
                            p,
                            new PlaceNearbySearchQuery(
                                    new GeoCircle(anchor.latitude(), anchor.longitude(), 2000),
                                    List.of(a.required("includedType").asString()),
                                    PlaceNearbySearchQuery.RankPreference.DISTANCE));
                } catch (PlacesUnavailableException | PlacesTimeoutException unavailable) {
                    yield Map.of("unavailable", text(locale, "A busca de locais no Google Places está indisponível agora.",
                            "Google Places search is currently unavailable."));
                }
            }
            case previousPlaces ->
                    previousPlaces.execute(p, t).stream()
                            .filter(found -> found.match() != PreviousPlaces.Match.OTHER)
                            .map(
                                    found ->
                                            new PreviousPlace(
                                                    found.place().placeId(),
                                                    found.place().displayName(),
                                                    found.place().formattedAddress(),
                                                    found.tripName(),
                                                    found.place().weekdayDescriptions(),
                                                    found.place().openingHoursAsOf()))
                            .toList();
            default -> throw new IllegalArgumentException();
        };
    }
}
