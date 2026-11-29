package com.poente.api.assistant.application;

import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.domain.AssistantMessage;
import java.time.LocalTime;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Server-side check that a move says which of several same-titled activities on its source day it
 * means, so the planner never picks one for the traveler.
 *
 * <p>An activity counts as identified when the traveler's words name its time next to its title
 * ("o Passeio das 9h", "o das 9h"), or repeat the label of a choice the server offered ("Passeio
 * sem horário"). Moving every twin is also clear when the title is in the plural ("os passeios").
 * Words in an answer to an Atlas question count together with the message that question answered.
 */
final class MoveAmbiguity {
    /** Earlier traveler messages that still belong to the move, each answered with a question. */
    private static final int ANSWERED_QUESTIONS = 2;

    private static final String NEAR_TIME = "\\s+(?:(?:das|de|da|do|as|a)\\s+)?";

    /** The question the server asks instead of the move; several choices may be picked. */
    record Question(String text, List<String> choices) {}

    private record SameDayActivity(String id, String title, LocalTime start) {
        String label() {
            return title + (start == null ? " sem horário" : " às " + start);
        }
    }

    private final String request;

    MoveAmbiguity(List<AssistantMessage> messages) {
        var words = new ArrayDeque<String>();
        int last = messages.size() - 1;
        if (last >= 0 && messages.get(last).role() == AssistantMessage.Role.USER) {
            words.addFirst(travelerWords(messages.get(last).content()));
            for (int i = last - 1;
                    words.size() <= ANSWERED_QUESTIONS
                            && i >= 1
                            && messages.get(i).role() == AssistantMessage.Role.ASSISTANT
                            && Objects.toString(messages.get(i).content(), "").strip().endsWith("?")
                            && messages.get(i - 1).role() == AssistantMessage.Role.USER;
                    i -= 2) words.addFirst(messages.get(i - 1).content());
        }
        request = normalize(String.join("\n", words));
    }

    /**
     * The question to ask instead of {@code move}, given the itinerary read from its source day,
     * or null when the traveler's words tell the activities apart.
     */
    Question check(Object itinerary, Command move) {
        var moved = new HashSet<String>();
        for (var id : move.args().path("activityIds")) moved.add(id.asString(""));
        String source = move.args().path("sourceDate").asString("");
        for (var same : twinsOn(itinerary, source).values()) {
            var chosen = same.stream().filter(a -> moved.contains(a.id())).toList();
            if (same.size() < 2 || chosen.isEmpty()) continue;
            var labels = same.stream().map(SameDayActivity::label).toList();
            // Twins with the same label cannot be told apart, so asking would never end.
            if (labels.stream().map(MoveAmbiguity::normalize).distinct().count() < same.size())
                continue;
            boolean clear =
                    chosen.stream().allMatch(this::identified)
                            || chosen.size() == same.size() && plural(same.getFirst().title());
            if (!clear) {
                String title = same.getFirst().title();
                return new Question("Qual " + title + " você quer mover?", labels);
            }
        }
        return null;
    }

    private boolean identified(SameDayActivity a) {
        String title = Pattern.quote(normalize(a.title()));
        String subject = "(?:" + title + "|\\b(?:o|a|aquele|aquela)(?=" + NEAR_TIME + "\\d))";
        String when =
                a.start() == null
                        ? "sem horario"
                        : "0?"
                                + a.start().getHour()
                                + "\\s*(?:h|:|horas?)\\s*"
                                + (a.start().getMinute() == 0
                                        ? "(?:00)?"
                                        : "%02d".formatted(a.start().getMinute()))
                                + "(?!\\d)";
        return Pattern.compile("(?U)\\b" + subject + NEAR_TIME + when).matcher(request).find();
    }

    /** The title in the plural, e.g. "passeios de barco", "jantares", "paes". */
    private boolean plural(String title) {
        var words = normalize(title).split("\\s+", 2);
        String first = words[0];
        var forms = new ArrayList<>(List.of(first + "s"));
        if (first.matches(".*[rzs]")) forms.add(first + "es");
        if (first.endsWith("ao"))
            forms.addAll(
                    List.of(first.replaceFirst("ao$", "oes"), first.replaceFirst("ao$", "aes")));
        if (first.endsWith("l")) forms.add(first.replaceFirst("l$", "is"));
        String rest = words.length > 1 ? "\\s+" + Pattern.quote(words[1]) : "";
        return forms.stream()
                .anyMatch(
                        form ->
                                Pattern.compile("(?U)\\b" + Pattern.quote(form) + rest + "\\b")
                                        .matcher(request)
                                        .find());
    }

    /** The source day's activities grouped by normalized title. */
    private static Map<String, List<SameDayActivity>> twinsOn(Object itinerary, String source) {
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
        return twins;
    }

    /** The traveler's own words, after the context data the chat puts before them. */
    private static String travelerWords(String content) {
        int start = content.lastIndexOf(AtlasPlanner.TRAVELER_MESSAGE);
        return start < 0
                ? content
                : content.substring(start + AtlasPlanner.TRAVELER_MESSAGE.length());
    }

    private static String normalize(String text) {
        return java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
    }
}
