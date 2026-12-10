package com.poente.api.assistant.application;

import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.application.port.LodgingSearch;
import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.*;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.GetActivityUseCase;
import com.poente.api.trips.application.GetTripUseCase;
import com.poente.api.trips.application.TripCalendar;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.ActivityType;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripBudget;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
class LodgingCapabilities {
    private static final Set<String> FILTERS = Set.of(
            "airConditioning", "breakfastIncluded", "freeCancellation", "freeWiFi", "gym",
            "kitchen", "parking", "petFriendly", "pool", "spa");
    private final GetTripUseCase trips;
    private final GetActivityUseCase activity;
    private final SearchPlacesUseCase places;
    private final GetPlaceDetailsUseCase details;
    private final LodgingSearch lodging;
    private final AuthUserRepository users;
    private final TripCalendar calendar;
    private final Clock clock;
    private final ObjectMapper json;

    LodgingCapabilities(
            GetTripUseCase trips, GetActivityUseCase activity,
            SearchPlacesUseCase places, GetPlaceDetailsUseCase details, LodgingSearch lodging,
            AuthUserRepository users, TripCalendar calendar, Clock clock, ObjectMapper json) {
        this.trips = trips;
        this.activity = activity;
        this.places = places;
        this.details = details;
        this.lodging = lodging;
        this.users = users;
        this.calendar = calendar;
        this.clock = clock;
        this.json = json;
    }

    record Search(String area, LocalDate arrival, LocalDate departure, int adults, List<Integer> childAges,
                  int rooms, Instant queriedAt, LodgingSearch.Result result, boolean portuguese, JsonNode criteria) {
        /** The provider failed, as opposed to finding nothing or not locating the area. */
        boolean priceless() {
            return result != null && result.status() != LodgingSearch.Status.FOUND
                    && result.status() != LodgingSearch.Status.EMPTY;
        }
    }

    static final class InvalidStayDates extends IllegalArgumentException {}

    Search search(AuthPrincipal principal, UUID tripId, JsonNode args) {
        var trip = trips.execute(principal, tripId);
        var arrival = LocalDate.parse(args.required("arrival").asString());
        var departure = LocalDate.parse(args.required("departure").asString());
        if (arrival.isBefore(calendar.resolve(null)) || arrival.isBefore(trip.startDate())
                || departure.isAfter(trip.endDate()) || !departure.isAfter(arrival)) {
            throw new InvalidStayDates();
        }
        if (!args.isObject()) throw new IllegalArgumentException();
        int adults = integer(args.required("adults"), 1, 48);
        int rooms = integer(args.required("rooms"), 1, Math.min(adults, 6));
        var ages = new ArrayList<Integer>();
        var childAges = args.required("childAges");
        if (!childAges.isArray()) throw new IllegalArgumentException();
        for (var age : childAges) ages.add(integer(age, 0, 17));
        if (adults + ages.size() > rooms * 8) throw new IllegalArgumentException("Too many guests.");
        var filters = new LinkedHashMap<String, Boolean>();
        for (var name : args.path("filters").propertyNames())
            if (FILTERS.contains(name) && args.path("filters").path(name).isBoolean()) {
                filters.put(name, args.path("filters").path(name).asBoolean());
            }
        Integer maxPrice = args.hasNonNull("maxPrice") ? integer(args.path("maxPrice"), 1, Integer.MAX_VALUE) : null;
        String name = args.path("name").asString("").strip();
        if (name.length() > 120) throw new IllegalArgumentException("A hotel name has at most 120 characters.");
        boolean portuguese = portuguese(principal, args);
        var point = locate(principal, trip, args, !name.isEmpty());
        String query = name.isEmpty() ? null : point.area().isBlank() ? name : name + " " + point.area();
        var result = name.isEmpty() && !point.located() ? null : lodging.search(new LodgingSearch.Request(
                point.latitude(), point.longitude(), query, arrival, departure, adults, ages, rooms,
                trip.defaultCurrency(), portuguese, filters, maxPrice, !args.path("perNight").asBoolean(false)));
        return new Search(point.area(), arrival, departure, adults, List.copyOf(ages), rooms, clock.instant(), result,
                portuguese, criteria(args, portuguese));
    }

    private record Point(String area, Double latitude, Double longitude) {
        boolean located() {
            return latitude != null && longitude != null;
        }
    }

    /**
     * The reference point of a search: an itinerary activity, the named area, or the trip's only
     * destination. A name search may go without one; any other search needs an area.
     */
    private Point locate(AuthPrincipal principal, Trip trip, JsonNode args, boolean optional) {
        String area = args.path("area").asString("").strip();
        try {
            if (args.hasNonNull("activityId")) {
                var anchor = activity.execute(principal, trip.id(), UUID.fromString(args.required("activityId").asString()));
                return anchor.place() == null ? new Point(anchor.title(), null, null)
                        : new Point(anchor.title(), anchor.place().latitude(), anchor.place().longitude());
            }
            if (area.isBlank() && trip.destinations().size() == 1) area = trip.destinations().getFirst();
            if (area.isBlank()) {
                if (optional) return new Point("", null, null);
                throw new IllegalArgumentException("A hotel search needs a destination.");
            }
            var matches = places.searchText(principal, new PlaceTextSearchQuery(area + ", " + trip.country().name(), null, null));
            if (matches.isEmpty()) return new Point(area, null, null);
            var place = details.execute(principal, new PlaceDetailsQuery(matches.getFirst().placeId(), null));
            return new Point(place.displayName(), place.latitude(), place.longitude());
        } catch (PlacesUnavailableException | PlacesTimeoutException | PlaceNotFoundException | ActivityNotFoundException unavailable) {
            // The traveler can refine the search or provide a different reference point.
            return new Point(area, null, null);
        }
    }

    /** Forecast monthly hotel rates near the area, read by the planner as data; never a quote. */
    Object priceTrends(AuthPrincipal principal, UUID tripId, JsonNode args) {
        var trip = trips.execute(principal, tripId);
        var point = locate(principal, trip, args, false);
        if (!point.located()) return Map.of("unavailable", "Não consegui localizar a região para a previsão de preços.");
        var current = YearMonth.from(calendar.resolve(null));
        var start = args.hasNonNull("startMonth") ? YearMonth.parse(args.required("startMonth").asString()) : current;
        var end = args.hasNonNull("endMonth") ? YearMonth.parse(args.required("endMonth").asString()) : start.plusMonths(5);
        if (start.isBefore(current)) start = current;
        if (end.isBefore(start) || end.isAfter(start.plusMonths(11))) throw new IllegalArgumentException();
        var trends = lodging.priceTrends(new LodgingSearch.TrendsRequest(point.latitude(), point.longitude(), start, end,
                trip.defaultCurrency(), portuguese(principal, args)));
        if (trends.status() != LodgingSearch.Status.FOUND) {
            return Map.of("unavailable", "A previsão de preços de hospedagem do trivago está indisponível agora.");
        }
        var data = new LinkedHashMap<String, Object>();
        data.put("fonte", "Previsão de diárias médias do trivago (não é cotação nem disponibilidade)");
        data.put("destino", trends.destination() == null ? point.area() : trends.destination());
        data.put("moeda", trip.defaultCurrency());
        data.put("meses", trends.months());
        return data;
    }

    private JsonNode criteria(JsonNode args, boolean portuguese) {
        var allowed = json.createObjectNode().put("locale", portuguese ? "pt-BR" : "en");
        for (var key : List.of("area", "activityId", "name", "arrival", "departure", "adults", "rooms",
                "childAges", "maxPrice", "perNight", "filters")) {
            if (args.has(key)) allowed.set(key, args.get(key));
        }
        return allowed;
    }

    record Quote(Command command, boolean portuguese) {}

    Quote quote(AuthPrincipal principal, UUID tripId, JsonNode block, JsonNode offer) {
        var trip = trips.execute(principal, tripId);
        var arrival = LocalDate.parse(block.required("arrival").asString());
        var departure = LocalDate.parse(block.required("departure").asString());
        boolean portuguese = block.required("portuguese").asBoolean();
        if (arrival.isBefore(calendar.resolve(null)) || arrival.isBefore(trip.startDate())
                || departure.isAfter(trip.endDate())) return new Quote(null, portuguese);
        var patch = json.createObjectNode()
                .put("title", offer.required("name").asString())
                .put("type", ActivityType.ACCOMMODATION.name())
                .put("startDate", arrival.toString()).put("endDate", departure.toString())
                .put("status", "quoted").put("trivagoQuoteLocale", portuguese ? "pt-BR" : "en")
                .put("notes", (portuguese ? "Cotação consultada no trivago em " : "Quote checked on trivago on ")
                        + block.required("queriedAt").asString().substring(0, 10)
                        + " · " + offer.required("advertiser").asString());
        if (offer.path("total").isNumber() && trip.defaultCurrency().equals(offer.path("currency").asString(""))) {
            BigDecimal total = offer.path("total").decimalValue().stripTrailingZeros();
            if (total.scale() <= trip.currencyFractionDigits() && total.precision() - total.scale() <= 12) {
                patch.set("cost", json.valueToTree(new TripBudget.Cost(total.toPlainString(), trip.defaultCurrency())));
            }
        }
        String placeId = placeNear(principal, offer);
        if (placeId != null) patch.put("placeId", placeId);
        return new Quote(new Command(Capability.createActivity, patch), portuguese);
    }

    /**
     * The Google place of a quoted hotel, so the stay gets the address and map of any chosen place:
     * the first text match by name, accepted only within 300 m of the provider's coordinates.
     */
    private String placeNear(AuthPrincipal principal, JsonNode offer) {
        if (!offer.path("latitude").isNumber() || !offer.path("longitude").isNumber()) return null;
        double latitude = offer.path("latitude").asDouble();
        double longitude = offer.path("longitude").asDouble();
        try {
            var matches = places.searchText(principal, new PlaceTextSearchQuery(
                    offer.required("name").asString(), new GeoCircle(latitude, longitude, 300), null));
            if (matches.isEmpty()) return null;
            var place = details.execute(principal, new PlaceDetailsQuery(matches.getFirst().placeId(), null));
            return place.latitude() != null && place.longitude() != null
                    && LodgingSearch.kilometers(latitude, longitude, place.latitude(), place.longitude()) <= 0.3
                    ? place.placeId() : null;
        } catch (PlacesUnavailableException | PlacesTimeoutException | PlaceNotFoundException
                 | InvalidPlaceQueryException unavailable) {
            return null;
        }
    }

    private boolean portuguese(AuthPrincipal principal, JsonNode criteria) {
        return SupportedLocale.fromCode(criteria.path("locale").asString(""))
                .or(() -> users.findById(principal.userId()).map(AuthUser::preferredLocale))
                .orElse(SupportedLocale.PT_BR) == SupportedLocale.PT_BR;
    }

    private static int integer(JsonNode node, int min, int max) {
        if (!node.isIntegralNumber() || !node.canConvertToInt()) throw new IllegalArgumentException();
        int value = node.asInt();
        if (value < min || value > max) throw new IllegalArgumentException();
        return value;
    }
}
