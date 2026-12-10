package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasRecords.cost;
import static com.poente.api.assistant.application.AtlasRecords.id;
import static com.poente.api.assistant.application.AtlasRecords.merge;
import static com.poente.api.assistant.application.AtlasRecords.requireExactCost;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.domain.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.domain.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
class ActivityCapabilities implements CapabilityHandler {
    private final GetTripUseCase trip;
    private final GetActivityUseCase activity;
    private final GetTripItineraryUseCase itinerary;
    private final ListPreviousPlacesUseCase previousPlaces;
    private final GetPlaceDetailsUseCase placeDetails;
    private final CreateActivityUseCase createActivity;
    private final UpdateActivityUseCase updateActivity;
    private final DeleteActivityUseCase deleteActivity;
    private final ObjectMapper json;
    private final AtlasRecords records;
    private final TripCalendar calendar;

    ActivityCapabilities(
            GetTripUseCase trip,
            GetActivityUseCase activity,
            GetTripItineraryUseCase itinerary,
            ListPreviousPlacesUseCase previousPlaces,
            GetPlaceDetailsUseCase placeDetails,
            CreateActivityUseCase createActivity,
            UpdateActivityUseCase updateActivity,
            DeleteActivityUseCase deleteActivity,
            ObjectMapper json,
            AtlasRecords records, TripCalendar calendar) {
        this.trip = trip;
        this.activity = activity;
        this.itinerary = itinerary;
        this.previousPlaces = previousPlaces;
        this.placeDetails = placeDetails;
        this.createActivity = createActivity;
        this.updateActivity = updateActivity;
        this.deleteActivity = deleteActivity;
        this.json = json;
        this.records = records;
        this.calendar = calendar;
    }

    @Override
    public Preview preview(AuthPrincipal p, UUID t, Command c, ObjectNode patch) {
        if (c.action().readOnly()) throw new IllegalArgumentException();
        ObjectNode before = json.createObjectNode();
        JsonNode after = json.createObjectNode();
        boolean allowDuplicate = patch.path("allowDuplicate").asBoolean(false);
        patch.remove("allowDuplicate");
        boolean trivagoQuote = c.action() == Capability.createActivity && patch.path("trivagoQuoteLocale").isString();
        patch.remove("trivagoQuoteLocale");
        var scope = trip.execute(p, t);
        Activity existing = null;
        if (c.action() != Capability.createActivity) {
            existing = activity.execute(p, t, id(patch));
            before = records.editable(existing, ActivityDetails.class);
            patch.remove("activityId");
        }
        var cost = patch.remove("cost");
        if (cost != null) {
            // A deletion takes no cost; nothing is exact enough to pass for it.
            requireExactCost(c.action() == Capability.deleteActivity ? null : cost);
        }
        if (existing != null
                && (cost != null || c.action() == Capability.deleteActivity)
                && existing.costAmount() != null) {
            before.set("cost", json.valueToTree(cost(existing.costAmount(), scope)));
        }
        if (c.action() != Capability.deleteActivity) {
            if (patch.has("place")) throw new IllegalArgumentException();
            if (patch.has("placeId")) {
                patch.set(
                        "place",
                        json.valueToTree(
                                activityPlace(p, t, patch.remove("placeId").asString())));
            }
            if (c.action() == Capability.updateActivity
                    && (patch.has("startDate")
                                    && !patch.get("startDate")
                                            .equals(before.get("startDate"))
                            || patch.has("endDate")
                                    && !patch.get("endDate").equals(before.get("endDate"))))
                throw new UseMoveActivitiesException();
            if (patch.has("status")) {
                patch.put("status", ActivityStatus.fromWire(patch.path("status").asString("")).name());
            }
            if (c.action() == Capability.createActivity
                    && patch.has("startDate")
                    && !patch.has("endDate")) {
                patch.set("endDate", patch.get("startDate"));
            }
            var v =
                    json.treeToValue(
                            merge(before, patch, ActivityDetails.class),
                            ActivityDetails.class);
            var costChange = cost == null ? null : json.treeToValue(cost, TripBudget.Cost.class);
            var checked =
                    new Activity(
                            p.userId(),
                            t,
                            v.type(),
                            v.subType(),
                            v.title(),
                            v.place(),
                            v.startDate(),
                            v.endDate(),
                            v.startTime(),
                            v.endTime(),
                            v.notes(),
                            v.status(),
                            Instant.EPOCH,
                            Instant.EPOCH,
                            costChange == null ? null : costChange.resolve(scope.defaultCurrency()));
            checked.ensureWithinTripDates(scope.startDate(), scope.endDate());
            if (c.action() == Capability.createActivity
                    && !allowDuplicate
                    && hasTitleOn(p, t, v.startDate(), v.title()))
                throw new DuplicateActivityException(v.title());
            var result = records.editable(checked, ActivityDetails.class);
            if (costChange != null) {
                result.set("cost", json.valueToTree(new TripBudget.Cost(
                        checked.costAmount().toPlainString(), scope.defaultCurrency())));
            }
            if (trivagoQuote) {
                if (checked.startDate().isBefore(calendar.resolve(null))) {
                    throw new InvalidActivityException("The quoted stay has already started");
                }
                boolean overlaps = itinerary.execute(p, t).days().stream().flatMap(day -> day.banners().stream())
                        .anyMatch(stay -> stay.type() == ActivityType.ACCOMMODATION
                                && stay.startDate().isBefore(checked.endDate())
                                && stay.endDate().isAfter(checked.startDate()));
                before.put("overlappingAccommodation", overlaps);
            }
            after = result;
        }
        return new Preview(c, before, after);
    }

    @Override
    public UUID apply(AuthPrincipal p, UUID t, Preview v) {
        var c = v.command();
        switch (c.action()) {
            case createActivity ->
                    createActivity.execute(
                            p, t, json.treeToValue(v.after(), ActivityDetails.class));
            case updateActivity -> {
                var details = json.treeToValue(v.after(), ActivityDetails.class);
                if (c.args().has("status") && c.args().size() == 2) {
                    updateActivity.updateStatus(p, t, id(c.args()), details.status());
                } else {
                    updateActivity.execute(p, t, id(c.args()), details);
                }
            }
            case deleteActivity -> deleteActivity.execute(p, t, id(c.args()));
            default -> throw new IllegalArgumentException();
        }
        return null;
    }

    @Override
    public String target(Command c) {
        return switch (c.action()) {
            case createActivity -> UUID.randomUUID().toString();
            case updateActivity, deleteActivity -> id(c.args()).toString();
            default -> c.action().name();
        };
    }

    /**
     * The snapshot for a new activity's place: an earlier trip's own snapshot when the
     * previousPlaces read can return it, otherwise current Google details for a searched or chosen
     * place. An ID Google does not resolve goes back to the planner as a correction.
     */
    private ActivityPlace activityPlace(AuthPrincipal p, UUID t, String placeId) {
        var previous =
                previousPlaces.execute(p, t).stream()
                        .filter(found -> found.match() != PreviousPlaces.Match.OTHER)
                        .map(PreviousPlaces.PreviousPlace::place)
                        .filter(place -> place.placeId().equals(placeId))
                        .findFirst();
        if (previous.isPresent()) return previous.get();
        try {
            return snapshot(placeDetails.execute(p, new PlaceDetailsQuery(placeId, null)));
        } catch (PlaceNotFoundException | PlacesUnavailableException | PlacesTimeoutException e) {
            throw new IllegalArgumentException(e);
        }
    }

    private static ActivityPlace snapshot(Place place) {
        var range = place.priceRange();
        return new ActivityPlace(
                place.placeId(),
                place.displayName(),
                place.formattedAddress(),
                place.latitude(),
                place.longitude(),
                place.primaryType(),
                place.types(),
                place.rating(),
                place.userRatingCount(),
                place.weekdayDescriptions(),
                place.priceLevel(),
                range == null
                        ? null
                        : new ActivityPlace.PriceRange(money(range.startPrice()), money(range.endPrice())),
                place.websiteUri(),
                place.internationalPhoneNumber(),
                place.googleMapsUri(),
                null);
    }

    private static ActivityPlace.Money money(PlaceMoney money) {
        return money == null ? null : new ActivityPlace.Money(money.currencyCode(), money.amount());
    }

    private boolean hasTitleOn(AuthPrincipal p, UUID t, LocalDate date, String title) {
        String wanted = title.strip().toLowerCase(Locale.ROOT);
        return itinerary.execute(p, t).days().stream()
                .filter(d -> d.date().equals(date))
                .flatMap(AtlasRecords::dayActivities)
                .anyMatch(v -> v.title().strip().toLowerCase(Locale.ROOT).equals(wanted));
    }
}
