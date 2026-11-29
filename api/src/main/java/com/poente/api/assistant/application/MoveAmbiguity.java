package com.poente.api.assistant.application;

import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.domain.AssistantMessage;
import java.time.LocalTime;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Server-side check that a move names which of several same-titled activities on its source day
 * it means, so the planner never picks one for the traveler: moving every twin needs a plural
 * request, moving some needs the request to name their times.
 */
final class MoveAmbiguity {
    private static final Pattern TIME =
            Pattern.compile("(?<!\\d)([01]?\\d|2[0-3])\\s*(?:h|:|horas?)\\s*([0-5]\\d)?");

    /** The question the server asks instead of the move. */
    record Question(String text, List<String> choices) {}

    private record SameDayActivity(String id, String title, LocalTime start) {}

    private final String request;
    private final Set<LocalTime> times = new HashSet<>();

    /** Reads the traveler's own words from the turn's last message, after the context data. */
    MoveAmbiguity(List<AssistantMessage> messages) {
        String words = "";
        if (!messages.isEmpty() && messages.getLast().role() == AssistantMessage.Role.USER) {
            String content = messages.getLast().content();
            int start = content.lastIndexOf(AtlasPlanner.TRAVELER_MESSAGE);
            words =
                    start < 0
                            ? content
                            : content.substring(start + AtlasPlanner.TRAVELER_MESSAGE.length());
        }
        request = normalize(words);
        for (var time = TIME.matcher(request); time.find(); )
            times.add(
                    LocalTime.of(
                            Integer.parseInt(time.group(1)),
                            time.group(2) == null ? 0 : Integer.parseInt(time.group(2))));
    }

    /**
     * The question to ask instead of {@code move}, given the itinerary read from its source day,
     * or null when the request tells the activities apart.
     */
    Question check(Object itinerary, Command move) {
        var moved = new HashSet<String>();
        for (var id : move.args().path("activityIds")) moved.add(id.asString(""));
        String source = move.args().path("sourceDate").asString("");
        var twins = new LinkedHashMap<String, List<SameDayActivity>>();
        if (itinerary instanceof List<?> days)
            for (var d : days)
                if (d instanceof Map<?, ?> day
                        && String.valueOf(day.get("date")).equals(source)
                        && day.get("activities") instanceof List<?> rows)
                    for (var row : rows)
                        if (row instanceof List<?> r && r.size() > 2)
                            twins.computeIfAbsent(
                                            normalize(String.valueOf(r.get(1))),
                                            ignored -> new ArrayList<>())
                                    .add(
                                            new SameDayActivity(
                                                    String.valueOf(r.get(0)),
                                                    String.valueOf(r.get(1)),
                                                    r.get(2) instanceof LocalTime t ? t : null));
        for (var group : twins.entrySet()) {
            var same = group.getValue();
            var chosen = same.stream().filter(a -> moved.contains(a.id())).toList();
            if (same.size() < 2 || chosen.isEmpty()) continue;
            boolean clear =
                    chosen.size() == same.size()
                            ? Pattern.compile(
                                            "(?U)\\b(tod[oa]s|amb[oa]s|os dois|as duas|"
                                                    + Pattern.quote(group.getKey())
                                                    + "s)\\b")
                                    .matcher(request)
                                    .find()
                            : chosen.stream().allMatch(a -> times.contains(a.start()));
            if (clear) continue;
            var choices = new ArrayList<String>();
            for (var a : same)
                choices.add(a.title() + (a.start() == null ? " sem horário" : " às " + a.start()));
            return new Question("Qual " + same.getFirst().title() + " você quer mover?", choices);
        }
        return null;
    }

    private static String normalize(String text) {
        return java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
    }
}
