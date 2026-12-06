package com.poente.api.assistant.infrastructure.gemini;

import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import java.util.*;

/**
 * JSON schemas that constrain Gemini's structured output for classification, planning, and
 * the cards reply.
 *
 * <p>Every map keeps its written order. Constrained decoding writes properties in schema order,
 * and {@code Map.of} reshuffles keys per JVM, which flipped the chosen {@code anyOf} variant from
 * one process to the next; every variant therefore starts with its {@code type}.
 */
final class PlanningSchema {
    private static final Map<String, ?> STRING = ordered("type", "string");
    private static final Map<String, ?> ARGS =
            ordered("type", "object", "additionalProperties", true);

    private PlanningSchema() {}

    static Map<String, ?> intent() {
        return objectSchema(
                ordered(
                        "intent",
                        stringEnum(Arrays.stream(Intent.values()).map(Enum::name).toList()),
                        "extraQuestion",
                        ordered("type", "boolean")));
    }

    /** A cards reply: its intro, then exactly one note per card. */
    static Map<String, ?> optionsReply(int cards) {
        return objectSchema(
                ordered(
                        "intro",
                        STRING,
                        "notes",
                        ordered(
                                "type", "array", "items", STRING, "minItems", cards, "maxItems",
                                cards)));
    }

    /** The step variants a stage accepts; lookup stages only read. */
    static Map<String, ?> forStage(
            List<Capability> capabilities, boolean hasPlaceOptions, PlanningStage stage) {
        var read = read(stage, capabilities);
        if (stage == PlanningStage.ITINERARY_LOOKUP || stage == PlanningStage.WEB_LOOKUP)
            return read;
        var variants = new ArrayList<Map<String, ?>>();
        if (stage == PlanningStage.GENERAL) variants.add(read);
        var proposal = proposal(stage, capabilities);
        if (proposal != null) variants.add(proposal);
        variants.add(question());
        if (stage == PlanningStage.MOVE_DECISION) variants.add(read);
        if (stage == PlanningStage.GENERAL && hasPlaceOptions) variants.add(options());
        if (stage == PlanningStage.GENERAL)
            variants.add(objectSchema(ordered("type", stringEnum(List.of("text")))));
        return ordered("type", "object", "anyOf", variants);
    }

    private static Map<String, ?> read(PlanningStage stage, List<Capability> capabilities) {
        var reads =
                stage == PlanningStage.GENERAL
                        ? capabilities.stream()
                                .filter(Capability::readOnly)
                                .map(Enum::name)
                                .toList()
                        : List.of(
                                (stage == PlanningStage.WEB_LOOKUP
                                                ? Capability.webSearch
                                                : Capability.itinerary)
                                        .name());
        return objectSchema(
                ordered(
                        "type",
                        stringEnum(List.of("read")),
                        "action",
                        stringEnum(reads),
                        "args",
                        ARGS));
    }

    /** Writes the stage may propose, or null when it has none. */
    private static Map<String, ?> proposal(PlanningStage stage, List<Capability> capabilities) {
        var writes =
                capabilities.stream()
                        .filter(cap -> !cap.readOnly() && cap != Capability.moveActivities)
                        .map(Enum::name)
                        .toList();
        var actions = new ArrayList<Map<String, ?>>();
        if (stage == PlanningStage.GENERAL && !writes.isEmpty())
            actions.add(objectSchema(ordered("action", stringEnum(writes), "args", ARGS)));
        if (capabilities.contains(Capability.moveActivities)) {
            var date = ordered("type", "string", "format", "date");
            var moveArgs =
                    objectSchema(
                            ordered(
                                    "sourceDate",
                                    date,
                                    "destinationDate",
                                    date,
                                    "activityIds",
                                    ordered("type", "array", "items", STRING, "minItems", 1)));
            actions.add(
                    objectSchema(
                            ordered(
                                    "action",
                                    stringEnum(List.of("moveActivities")),
                                    "args",
                                    moveArgs)));
        }
        if (actions.isEmpty()) return null;
        var item = actions.size() == 1 ? actions.getFirst() : ordered("anyOf", actions);
        return objectSchema(
                ordered(
                        "type",
                        stringEnum(List.of("proposal")),
                        "items",
                        ordered("type", "array", "items", item, "minItems", 1)));
    }

    private static Map<String, ?> question() {
        return objectSchema(
                ordered(
                        "type",
                        stringEnum(List.of("question")),
                        "text",
                        STRING,
                        "mode",
                        stringEnum(List.of("single", "multi")),
                        "choices",
                        ordered("type", "array", "items", STRING)));
    }

    private static Map<String, ?> options() {
        return objectSchema(
                ordered(
                        "type",
                        stringEnum(List.of("options")),
                        "text",
                        STRING,
                        "mode",
                        stringEnum(List.of("single", "multi")),
                        "ids",
                        ordered("type", "array", "items", STRING, "minItems", 1)));
    }

    private static Map<String, ?> objectSchema(Map<String, ?> properties) {
        return ordered(
                "type",
                "object",
                "properties",
                properties,
                "required",
                properties.keySet().stream().sorted().toList(),
                "additionalProperties",
                false);
    }

    private static Map<String, ?> ordered(Object... keysAndValues) {
        var map = new LinkedHashMap<String, Object>();
        for (int i = 0; i < keysAndValues.length; i += 2)
            map.put((String) keysAndValues[i], keysAndValues[i + 1]);
        return map;
    }

    private static Map<String, ?> stringEnum(List<String> values) {
        return ordered("type", "string", "enum", values);
    }
}
