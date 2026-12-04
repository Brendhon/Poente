package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasRecords.flag;
import static com.poente.api.assistant.application.AtlasRecords.merge;
import static com.poente.api.assistant.application.AtlasRecords.remainingTravelerCapacity;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.GetTripUseCase;
import com.poente.api.trips.application.SavedTravelersUseCase;
import com.poente.api.trips.application.SavedTravelersUseCase.Reference;
import com.poente.api.trips.application.SavedTravelersUseCase.Reviewed;
import com.poente.api.trips.application.SavedTravelersUseCase.Selection;
import com.poente.api.trips.application.TripTravelersUseCase;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.TravelerNotFoundException;
import com.poente.api.trips.domain.TripProfile;
import com.poente.api.trips.domain.TripTraveler;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
class TravelerCapabilities implements CapabilityHandler {
    private final GetTripUseCase trip;
    private final TripTravelersUseCase travelers;
    private final SavedTravelersUseCase savedTravelers;
    private final ObjectMapper json;
    private final AtlasRecords records;

    TravelerCapabilities(
            GetTripUseCase trip,
            TripTravelersUseCase travelers,
            SavedTravelersUseCase savedTravelers,
            ObjectMapper json,
            AtlasRecords records) {
        this.trip = trip;
        this.travelers = travelers;
        this.savedTravelers = savedTravelers;
        this.json = json;
        this.records = records;
    }

    @Override
    public Object read(AuthPrincipal p, UUID t, Command c) {
        var a = c.args();
        return switch (c.action()) {
            case travelers -> travelers.getRoster(p, t).travelers().stream().map(v -> {
                var data = records.editable(v.details(), TripTraveler.Details.class);
                return data.put("travelerId", v.id().toString());
            }).toList();
            case savedTravelers -> {
                var page = savedTravelers.list(p, a.path("page").asInt(0), 20);
                // Ordered keys keep the model's context identical across JVMs.
                var read = new LinkedHashMap<String, Object>();
                read.put("self", savedTravelers.self(p));
                read.put("items", page.items());
                read.put("total", page.total());
                read.put("page", page.page());
                read.put("size", page.size());
                yield read;
            }
            case travelerSources -> {
                String query = a.path("query").asString("").strip();
                if (query.isEmpty() || query.length() > 100) throw new IllegalArgumentException("Expected a trip name");
                yield savedTravelers.sources(p, query, a.path("page").asInt(0), 20);
            }
            default -> throw new IllegalArgumentException();
        };
    }

    @Override
    public Preview preview(AuthPrincipal p, UUID t, Command c, ObjectNode patch) {
        ObjectNode before = json.createObjectNode();
        JsonNode after = json.createObjectNode();
        switch (c.action()) {
            case reuseTraveler -> {
                var person = savedTravelers.candidate(p, reuseReference(c));
                var group = travelers.getRoster(p, t);
                if (group.travelers().stream().anyMatch(existing -> existing.identity().equals(person.personKey()))) {
                    throw new InvalidTripException("This person is already on the trip");
                }
                var result = records.editable(person.details(), TripTraveler.Details.class);
                if (patch.has("sourceTrip")) result.set("sourceTrip", patch.get("sourceTrip"));
                int count = group.travelers().size();
                group.trip().profile().validateTravelerCount(count + 1);
                result.put("remainingTravelerCapacity", remainingTravelerCapacity(group.trip().profile(), count));
                after = result;
            }
            case removeSavedTraveler -> {
                if (patch.size() != 1) throw new IllegalArgumentException("Only travelerId is allowed");
                var person = savedTravelers.get(p, UUID.fromString(patch.required("travelerId").asString()));
                before = records.editable(person.details(), TripTraveler.Details.class);
            }
            case addTraveler, updateTraveler, removeTraveler -> {
                var group = travelers.getRoster(p, t);
                var roster = group.travelers();
                boolean alreadyCounted = false;
                boolean saveForFuture = false;
                if (c.action() == Capability.addTraveler) {
                    alreadyCounted = flag(patch, "alreadyCounted");
                    saveForFuture = flag(patch, "saveForFuture");
                } else {
                    UUID travelerId = UUID.fromString(patch.required("travelerId").asString());
                    patch.remove("travelerId");
                    var target = roster.stream()
                            .filter(v -> v.id().equals(travelerId))
                            .findFirst()
                            .orElseThrow(TravelerNotFoundException::new);
                    before = records.editable(target.details(), TripTraveler.Details.class);
                }
                var result = json.createObjectNode();
                if (c.action() == Capability.removeTraveler && !patch.isEmpty()) {
                    throw new IllegalArgumentException("Only travelerId is allowed for removal");
                }
                if (c.action() != Capability.removeTraveler) {
                    var fields = merge(before, patch, TripTraveler.Details.class);
                    var details = json.treeToValue(fields, TripTraveler.Details.class);
                    result = records.editable(details, TripTraveler.Details.class);
                }
                if (c.action() != Capability.updateTraveler) {
                    var profile = group.trip().profile();
                    var nextProfile = alreadyCounted ? profile.identifyTraveler() : profile;
                    int nextCount = roster.size() + (c.action() == Capability.addTraveler ? 1 : -1);
                    nextProfile.validateTravelerCount(nextCount);
                    before.put("travelerCount", profile.effectiveTravelerCount(roster.size()));
                    result.put("travelerCount", nextProfile.effectiveTravelerCount(nextCount));
                    if (c.action() == Capability.addTraveler) {
                        if (saveForFuture) result.put("saveForFuture", true);
                        result.put("remainingTravelerCapacity", remainingTravelerCapacity(profile, roster.size()));
                    }
                }
                after = result;
            }
            default -> throw new IllegalArgumentException();
        }
        return new Preview(c, before, after);
    }

    @Override
    public UUID apply(AuthPrincipal p, UUID t, Preview v) {
        var c = v.command();
        switch (c.action()) {
            case addTraveler -> travelers.add(p, t,
                    new Selection(
                            json.treeToValue(records.editable(v.after(), TripTraveler.Details.class), TripTraveler.Details.class),
                            c.args().path("saveForFuture").asBoolean(false),
                            null),
                    c.args().path("alreadyCounted").asBoolean(false));
            case updateTraveler -> travelers.update(p, t,
                    UUID.fromString(c.args().required("travelerId").asString()),
                    json.treeToValue(records.editable(v.after(), TripTraveler.Details.class), TripTraveler.Details.class));
            case removeSavedTraveler -> savedTravelers.removeReviewed(p,
                    UUID.fromString(c.args().required("travelerId").asString()),
                    json.treeToValue(v.before(), TripTraveler.Details.class));
            case removeTraveler -> travelers.remove(p, t,
                    UUID.fromString(c.args().required("travelerId").asString()));
            default -> throw new IllegalArgumentException();
        }
        return null;
    }

    @Override
    public String target(Command c) {
        return switch (c.action()) {
            case addTraveler -> "addTraveler:" + UUID.randomUUID();
            case reuseTraveler -> "reuseTraveler:" + UUID.fromString(c.args().required("travelerId").asString());
            case updateTraveler, removeTraveler -> UUID.fromString(c.args().required("travelerId").asString()).toString();
            default -> c.action().name();
        };
    }

    void validateTravelerBatch(AuthPrincipal p, UUID t, List<Preview> additions) {
        if (additions.isEmpty()) return;
        var group = travelers.getRoster(p, t);
        int named = group.travelers().size();
        var profile = group.trip().profile();
        int newSlots = 0;
        int identified = 0;
        for (var item : additions) {
            var cmd = item.command();
            if (cmd.takesNewSlot()) newSlots++;
            else if (cmd.action() == Capability.addTraveler) identified++;
        }
        if (identified > Objects.requireNonNullElse(profile.travelerCount(), 0)) {
            throw new InvalidTripException("There are not enough unnamed travelers to identify");
        }
        int total = Objects.requireNonNullElse(profile.effectiveTravelerCount(named), 0) + newSlots;
        if (total > TripProfile.TRAVELER_COUNT_MAX) {
            throw new InvalidTripException("Total travelers must not exceed " + TripProfile.TRAVELER_COUNT_MAX);
        }
    }

    private static Reference reuseReference(Command command) {
        var args = command.args();
        UUID source = args.hasNonNull("sourceTripId") ? UUID.fromString(args.required("sourceTripId").asString()) : null;
        return new Reference(source, UUID.fromString(args.required("travelerId").asString()));
    }

    ImportPreview previewImport(AuthPrincipal p, UUID tripId, Command command) {
        if (command.args().size() != 1) throw new IllegalArgumentException("Only sourceTripId is allowed");
        UUID sourceId = UUID.fromString(command.args().required("sourceTripId").asString());
        if (sourceId.equals(tripId)) throw new InvalidTripException("A trip cannot import its own travelers");
        var group = travelers.getRoster(p, tripId);
        var known = group.travelers().stream().map(TripTraveler::identity).collect(Collectors.toSet());
        int remaining = remainingTravelerCapacity(group.trip().profile(), group.travelers().size());
        var sourceRoster = savedTravelers.source(p, sourceId);
        if (sourceRoster.isEmpty()) return new ImportPreview(List.of(), false);
        var sourceTrip = trip.execute(p, sourceId);
        var source = json.createObjectNode().put("name", sourceTrip.name())
                .put("startDate", sourceTrip.startDate().toString()).put("endDate", sourceTrip.endDate().toString());
        source.set("alreadyOnTrip", json.valueToTree(sourceRoster.stream()
                .filter(person -> known.contains(person.personKey())).map(person -> person.details().name()).toList()));
        if (remaining == 0) return new ImportPreview(List.of(), true);
        var results = sourceRoster.stream().filter(person -> !known.contains(person.personKey()))
                .map(person -> {
                    var args = json.createObjectNode().put("sourceTripId", sourceId.toString())
                            .put("travelerId", person.reference().travelerId().toString());
                    args.set("sourceTrip", source);
                    var fields = records.editable(person.details(), TripTraveler.Details.class);
                    fields.put("remainingTravelerCapacity", remaining);
                    fields.set("sourceTrip", source);
                    return new Preview(new Command(Capability.reuseTraveler, args), json.createObjectNode(), fields);
                }).toList();
        return new ImportPreview(results, false);
    }

    void applyTravelerReuse(AuthPrincipal p, UUID tripId, List<Preview> reviewed) {
        travelers.addSelections(p, tripId, reviewed.stream().map(item ->
                new Selection(null, false, new Reviewed(reuseReference(item.command()), json.treeToValue(
                        records.editable(item.after(), TripTraveler.Details.class), TripTraveler.Details.class)))).toList(), false);
    }
}
