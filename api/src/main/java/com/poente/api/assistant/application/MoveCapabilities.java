package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasActions.check;
import static com.poente.api.assistant.application.AtlasRecords.dayActivities;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.GetActivityUseCase;
import com.poente.api.trips.application.GetTripItineraryUseCase;
import com.poente.api.trips.application.MoveActivitiesUseCase;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
class MoveCapabilities implements CapabilityHandler {
    private final GetActivityUseCase activity;
    private final GetTripItineraryUseCase itinerary;
    private final MoveActivitiesUseCase move;
    private final ObjectMapper json;

    MoveCapabilities(
            GetActivityUseCase activity,
            GetTripItineraryUseCase itinerary,
            MoveActivitiesUseCase move,
            ObjectMapper json) {
        this.activity = activity;
        this.itinerary = itinerary;
        this.move = move;
        this.json = json;
    }

    @Override
    public Object read(AuthPrincipal p, UUID t, Command c) {
        if (c.action() != Capability.itinerary) throw new IllegalArgumentException();
        var a = c.args();
        var plan = itinerary.execute(p, t);
        var start =
                a.has("date")
                        ? LocalDate.parse(a.required("date").asString())
                        : plan.startDate();
        return plan.days().stream()
                .filter(d -> !d.date().isBefore(start))
                .limit(7)
                .map(
                        d -> {
                            // Ordered keys keep the model's context identical across JVMs.
                            var day = new LinkedHashMap<String, Object>();
                            day.put("date", d.date());
                            day.put(
                                    "activityFields",
                                    List.of("id", "title", "startTime", "endTime", "status", "costAmount"));
                            day.put(
                                    "activities",
                                    dayActivities(d)
                                            .map(
                                                    v ->
                                                            Arrays.asList(
                                                                    v.id(),
                                                                    v.title(),
                                                                    v.startTime(),
                                                                    v.endTime(),
                                                                    v.status().wireValue(),
                                                                    v.costAmount() == null ? null : v.costAmount().toPlainString()))
                                            .toList());
                            return day;
                        })
                .toList();
    }

    @Override
    public Preview preview(AuthPrincipal p, UUID t, Command c, ObjectNode patch) {
        return previewMoves(p, t, List.of(c)).getFirst();
    }

    @Override
    public String target(Command c) {
        return c.action() == Capability.moveActivities ? c.moveDays() : c.action().name();
    }

    List<Preview> previewMoves(AuthPrincipal p, UUID t, List<Command> moves) {
        var selections = new ArrayList<MoveActivitiesUseCase.Selection>();
        for (var c : moves) {
            check(t, c);
            if (c.action() != Capability.moveActivities) throw new IllegalArgumentException();
            var selection = json.treeToValue(c.args(), MoveActivitiesUseCase.Selection.class);
            if (selection.sourceDate() == null
                    || selection.destinationDate() == null
                    || selection.activityIds() == null
                    || selection.activityIds().isEmpty()
                    || selection.activityIds().stream().anyMatch(Objects::isNull))
                throw new IllegalArgumentException("Missing activity move arguments");
            selections.add(selection);
        }
        var previews = move.preview(p, t, selections);
        var result = new ArrayList<Preview>();
        for (int i = 0; i < moves.size(); i++) {
            var selection = selections.get(i);
            var preview = previews.get(i);
            ObjectNode before = json.createObjectNode();
            before.set(
                    "activities",
                    json.valueToTree(
                            selection.activityIds().stream()
                                    .map(id -> activity.execute(p, t, id))
                                    .toList()));
            ObjectNode impact = json.createObjectNode();
            impact.put("token", preview.token());
            impact.put("destinationDate", selection.destinationDate().toString());
            impact.set(
                    "schedule",
                    json.valueToTree(
                            preview.destinationDay().timedItems().stream()
                                    .filter(
                                            item ->
                                                    selection
                                                            .activityIds()
                                                            .contains(item.activity().id()))
                                    .map(
                                            item ->
                                                    Map.of(
                                                            "id",
                                                            item.activity().id(),
                                                            "conflicts",
                                                            item.conflictingActivityIds()))
                                    .toList()));
            result.add(new Preview(moves.get(i), before, impact));
        }
        return result;
    }

    void applyMoves(AuthPrincipal p, UUID t, List<Preview> moves, boolean overlaps) {
        var tokens = moves.stream().map(v -> v.after().required("token").asString()).distinct().toList();
        if (tokens.size() != 1) throw new IllegalArgumentException("Moves were not previewed together");
        move.confirm(
                p,
                t,
                moves.stream()
                        .map(
                                v ->
                                        json.treeToValue(
                                                v.command().args(),
                                                MoveActivitiesUseCase.Selection.class))
                        .toList(),
                tokens.getFirst(),
                overlaps);
    }
}
