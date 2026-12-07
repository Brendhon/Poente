package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasActions.ITINERARY_AGREED;
import static com.poente.api.assistant.application.AtlasRecords.flag;
import static com.poente.api.assistant.application.AtlasRecords.merge;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.application.SavedTravelersUseCase.Reference;
import com.poente.api.trips.application.SavedTravelersUseCase.Reviewed;
import com.poente.api.trips.application.SavedTravelersUseCase.Selection;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripProfile;
import com.poente.api.trips.domain.TripTraveler;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
class TripCapabilities implements CapabilityHandler {
    private final GetTripUseCase trip;
    private final GetTripItineraryUseCase itinerary;
    private final CreateTripUseCase createTrip;
    private final UpdateTripUseCase updateTrip;
    private final DeleteTripUseCase deleteTrip;
    private final TripTravelersUseCase travelers;
    private final SavedTravelersUseCase savedTravelers;
    private final ObjectMapper json;
    private final AtlasRecords records;

    TripCapabilities(
            GetTripUseCase trip,
            GetTripItineraryUseCase itinerary,
            CreateTripUseCase createTrip,
            UpdateTripUseCase updateTrip,
            DeleteTripUseCase deleteTrip,
            TripTravelersUseCase travelers,
            SavedTravelersUseCase savedTravelers,
            ObjectMapper json,
            AtlasRecords records) {
        this.trip = trip;
        this.itinerary = itinerary;
        this.createTrip = createTrip;
        this.updateTrip = updateTrip;
        this.deleteTrip = deleteTrip;
        this.travelers = travelers;
        this.savedTravelers = savedTravelers;
        this.json = json;
        this.records = records;
    }

    @Override
    public Object read(AuthPrincipal p, UUID t, Command c) {
        if (c.action() != Capability.trip) throw new IllegalArgumentException();
        var roster = travelers.getRoster(p, t);
        var data = records.editable(roster.trip(), TripDetails.class);
        int count = roster.travelers().size();
        data.put("travelerCount", roster.trip().profile().effectiveTravelerCount(count));
        data.put("namedTravelerCount", count);
        return data;
    }

    @Override
    public Preview preview(AuthPrincipal p, UUID t, Command c, ObjectNode patch) {
        ObjectNode before = json.createObjectNode();
        JsonNode after = json.createObjectNode();
        switch (c.action()) {
            case updateTrip, createTrip -> {
                // Kept in the command only: it decides whether confirming offers the itinerary.
                patch.remove(ITINERARY_AGREED);
                boolean shiftActivities = flag(patch, "shiftActivities");
                if (c.action() == Capability.createTrip && shiftActivities) {
                    throw new IllegalArgumentException("shiftActivities only applies to updateTrip");
                }
                if (patch.has("defaultCurrency")) throw new IllegalArgumentException("Change currency in trip settings");
                var rawTravelers = patch.remove("travelers");
                if (c.action() == Capability.updateTrip && rawTravelers != null) {
                    throw new IllegalArgumentException("Use addTraveler, updateTraveler or removeTraveler");
                }
                var resolvedTravelers = rawTravelers != null && !rawTravelers.isNull()
                        ? resolveCreateTravelers(p, rawTravelers)
                        : List.<ObjectNode>of();
                var roster = t == null ? null : travelers.getRoster(p, t);
                if (roster != null) before = records.tripDetails(roster.trip());
                var fields = merge(before, patch, TripDetails.class);
                var v = json.treeToValue(fields, TripDetails.class);
                var checkedPreview =
                        t != null
                                ? updateTrip.previewWithImpact(
                                        p, t, v, patch.path("profile").has("travelerCount"), shiftActivities)
                                : null;
                var checked =
                        checkedPreview != null
                                ? checkedPreview.trip()
                                : new Trip(
                                        p.userId(),
                                        p.userId(),
                                        v.name(),
                                        v.description(),
                                        v.country(),
                                        v.destinations(),
                                        v.startDate(),
                                        v.endDate(),
                                        v.profile(),
                                        Instant.EPOCH,
                                        Instant.EPOCH,
                                        v.defaultCurrency());
                checked.profile().validateTravelerCount(resolvedTravelers.size());
                var result = records.tripDetails(checked);
                if (shiftActivities && checkedPreview != null && checkedPreview.shiftedActivitiesCount() > 0) {
                    result.put("shiftedActivitiesCount", checkedPreview.shiftedActivitiesCount());
                }
                if (!resolvedTravelers.isEmpty()) {
                    result.set("travelers", json.valueToTree(resolvedTravelers));
                    result.put("effectiveTravelerCount", checked.profile().effectiveTravelerCount(resolvedTravelers.size()));
                }
                if (roster != null && !roster.travelers().isEmpty() && patch.path("profile").has("travelerCount")) {
                    int named = roster.travelers().size();
                    before.put("effectiveTravelerCount", roster.trip().profile().effectiveTravelerCount(named));
                    result.put("effectiveTravelerCount", checked.profile().effectiveTravelerCount(named));
                }
                after = result;
            }
            case deleteTrip -> {
                before = records.tripDetails(trip.execute(p, t));
                before.set(
                        "activities",
                        json.valueToTree(
                                itinerary.execute(p, t).days().stream()
                                        .flatMap(AtlasRecords::dayActivities)
                                        .distinct()
                                        .map(v -> List.of(v.id(), v.title()))
                                        .toList()));
            }
            default -> throw new IllegalArgumentException();
        }
        return new Preview(c, before, after);
    }

    @Override
    public UUID apply(AuthPrincipal p, UUID t, Preview v) {
        var c = v.command();
        switch (c.action()) {
            case createTrip -> {
                var details = json.treeToValue(records.editable(v.after(), TripDetails.class), TripDetails.class);
                var selections = new ArrayList<Selection>();
                var travelerNodes = v.after().path("travelers");
                if (travelerNodes.isArray()) {
                    for (var node : travelerNodes) {
                        var travelerDetails = json.treeToValue(
                                records.editable(node, TripTraveler.Details.class), TripTraveler.Details.class);
                        if (node.path("reused").asBoolean(false)) {
                            UUID travelerId = UUID.fromString(node.required("travelerId").asString());
                            selections.add(new Selection(
                                    null, false, new Reviewed(new Reference(null, travelerId), travelerDetails)));
                        } else {
                            selections.add(new Selection(
                                    travelerDetails, node.path("saveForFuture").asBoolean(false), null));
                        }
                    }
                }
                return createTrip.executeWithTravelers(p, details, selections).trip().id();
            }
            case updateTrip ->
                    updateTrip.execute(p, t, json.treeToValue(records.editable(v.after(), TripDetails.class), TripDetails.class),
                            c.args().path("profile").has("travelerCount"),
                            c.args().path("shiftActivities").asBoolean(false));
            case deleteTrip -> deleteTrip.execute(p, t);
            default -> throw new IllegalArgumentException();
        }
        return null;
    }

    private List<ObjectNode> resolveCreateTravelers(AuthPrincipal p, JsonNode raw) {
        if (!raw.isArray() || raw.size() > TripProfile.TRAVELER_COUNT_MAX) {
            throw new IllegalArgumentException("Invalid travelers");
        }
        var keys = new HashSet<UUID>();
        var nodes = new ArrayList<ObjectNode>();
        for (var item : raw) {
            if (!item.isObject()) throw new IllegalArgumentException("Invalid traveler");
            if (item.has("travelerId")) {
                if (item.size() != 1) {
                    throw new IllegalArgumentException("Send only travelerId for a saved traveler");
                }
                UUID travelerId = UUID.fromString(item.required("travelerId").asString());
                var person = savedTravelers.candidate(p, new Reference(null, travelerId));
                if (person.personKey() != null && !keys.add(person.personKey())) continue;
                var node = records.editable(person.details(), TripTraveler.Details.class);
                node.put("reused", true);
                node.put("travelerId", travelerId.toString());
                nodes.add(node);
            } else {
                var copy = (ObjectNode) item.deepCopy();
                boolean saveForFuture = flag(copy, "saveForFuture");
                var fields = merge(json.createObjectNode(), copy, TripTraveler.Details.class);
                var details = json.treeToValue(fields, TripTraveler.Details.class);
                var node = records.editable(details, TripTraveler.Details.class);
                node.put("reused", false);
                if (saveForFuture) node.put("saveForFuture", true);
                nodes.add(node);
            }
        }
        return nodes;
    }
}
