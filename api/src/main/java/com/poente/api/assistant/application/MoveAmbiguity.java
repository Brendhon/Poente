package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasLanguage.text;

import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.domain.AssistantMessage;
import com.poente.api.shared.i18n.SupportedLocale;
import java.text.Normalizer;
import java.time.LocalTime;
import java.util.*;
import java.util.regex.Pattern;
import tools.jackson.databind.node.ObjectNode;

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

    private static final String NEAR_TIME = "\\s+(?:(?:das|de|da|do|as|a|at)\\s+)?";

    /** The question the server asks instead of the move; several choices may be picked. */
    record Question(String text, List<String> choices) {}

    private record SameDayActivity(String id, String title, LocalTime start) {
        String label(SupportedLocale locale) {
            return title + (start == null ? text(locale, " sem horário", " with no time")
                    : text(locale, " às ", " at ") + start);
        }
    }

    private final String request;

    /** The traveler's latest message when it answers a question with picked choices, else "". */
    private final String choice;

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
        String latest = words.isEmpty() ? "" : normalize(words.getLast());
        // Free text the traveler adds after the picked labels ("— menos o das 15h") is no pick.
        int typed = latest.indexOf('—');
        choice =
                latest.startsWith("escolha do turno")
                        ? (typed < 0 ? latest : latest.substring(0, typed))
                        : "";
    }

    /**
     * {@code move} with exactly the same-titled activities the traveler just picked, for each
     * group of them on its source day that the move touches; unchanged without such a pick.
     */
    Command withChosenTwins(Object itinerary, Command move) {
        if (choice.isEmpty()) return move;
        var ids = new LinkedHashSet<String>();
        for (var id : move.args().path("activityIds")) ids.add(id.asString(""));
        boolean changed = false;
        String source = move.args().path("sourceDate").asString("");
        for (var same : twinsOn(itinerary, source).values()) {
            var picked = same.stream().filter(a -> identified(a, choice)).toList();
            if (same.size() < 2 || picked.isEmpty() || same.stream().noneMatch(a -> ids.contains(a.id())))
                continue;
            for (var a : same) changed |= picked.contains(a) ? ids.add(a.id()) : ids.remove(a.id());
        }
        if (!changed) return move;
        var args = (ObjectNode) move.args().deepCopy();
        var list = args.putArray("activityIds");
        ids.forEach(list::add);
        return new Command(move.action(), args);
    }

    /**
     * The day of the same-titled activities {@code labels} offer when the traveler just picked
     * among those same activities, or null when the question asks something new.
     */
    String repeatedTwinsDay(List<Object> itinerary, List<String> labels) {
        if (choice.isEmpty()) return null;
        var days =
                offeredTwins(itinerary, labels).stream()
                        .filter(o -> o.getValue().stream().anyMatch(a -> identified(a, choice)))
                        .map(Map.Entry::getKey)
                        .distinct()
                        .toList();
        // The same twins on several days leave the picked day unknown, so nothing is repeated.
        return days.size() == 1 ? days.getFirst() : null;
    }

    /**
     * The question to ask instead of {@code move}, given the itinerary read from its source day,
     * or null when the traveler's words tell the activities apart.
     */
    Question check(Object itinerary, Command move) {
        return check(itinerary, move, SupportedLocale.defaultLocale());
    }

    Question check(Object itinerary, Command move, SupportedLocale locale) {
        var moved = new HashSet<String>();
        for (var id : move.args().path("activityIds")) moved.add(id.asString(""));
        String source = move.args().path("sourceDate").asString("");
        for (var same : twinsOn(itinerary, source).values()) {
            var chosen = same.stream().filter(a -> moved.contains(a.id())).toList();
            if (same.size() < 2 || chosen.isEmpty()) continue;
            var labels = same.stream().map(activity -> activity.label(locale)).toList();
            // Twins with the same label cannot be told apart, so asking would never end.
            if (labels.stream().map(MoveAmbiguity::normalize).distinct().count() < same.size())
                continue;
            boolean clear =
                    chosen.stream().allMatch(a -> identified(a, request))
                            || chosen.size() == same.size() && plural(same.getFirst().title());
            if (!clear) {
                String title = same.getFirst().title();
                return new Question(text(locale, "Qual " + title + " você quer mover?",
                        "Which " + title + " do you want to move?"), labels);
            }
        }
        return null;
    }

    private static boolean identified(SameDayActivity a, String words) {
        String title = Pattern.quote(normalize(a.title()));
        String subject = "(?:" + title + "|\\b(?:o|a|aquele|aquela|the one)(?=" + NEAR_TIME + "\\d))";
        String when =
                a.start() == null
                        ? "(?:sem horario|with no time|without a time|unscheduled)"
                        : time(a.start());
        return Pattern.compile("(?U)\\b" + subject + NEAR_TIME + when).matcher(words).find();
    }

    private static String time(LocalTime start) {
        int hour = start.getHour();
        String minute = String.format(Locale.ROOT, "%02d", start.getMinute());
        String hour24 = (hour < 10 ? "0?" : "") + hour;
        String time24 = hour24 + "\\s*(?:h|:|horas?)\\s*"
                + (start.getMinute() == 0 ? "(?:00)?" : minute) + "(?!\\d|\\s*[ap]\\.?m)";
        int hour12 = hour % 12 == 0 ? 12 : hour % 12;
        String minutes12 = start.getMinute() == 0 ? "(?::00)?" : ":" + minute;
        String time12 = (hour12 < 10 ? "0?" : "") + hour12 + minutes12 + "\\s*"
                + (hour < 12 ? "a" : "p") + "\\.?m\\b";
        return "(?:" + time12 + "|" + time24 + ")";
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

    /** Lower case without accents or brackets, so "Trilha (sem horário)" reads as its words. */
    private static String normalize(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replaceAll("[()\\[\\]{}\"*_]", " ")
                .replaceAll("\\s+", " ")
                .strip()
                .toLowerCase(Locale.ROOT);
    }

    /** The IDs of the activities listed on {@code date} in an itinerary read. */
    static Set<String> activityIdsOn(Object itinerary, String date) {
        var ids = new HashSet<String>();
        for (var same : twinsOn(itinerary, date).values())
            for (var a : same) ids.add(a.id());
        return ids;
    }

    /**
     * Whether at least two labels each pick out one of several same-titled activities on a read
     * day by its time, as in "Passeio às 09:00" and "Passeio das 15h"; "Passeio no dia 11" does
     * not.
     */
    static boolean offersTwins(List<Object> itinerary, List<String> labels) {
        return !offeredTwins(itinerary, labels).isEmpty();
    }

    /** Whether every label gives a time or says "sem horário", as a label naming a twin does. */
    static boolean namesTimes(List<String> labels) {
        return labels.stream().allMatch(l -> TIME_LABEL.matcher(normalize(l)).find());
    }

    private static final Pattern TIME_LABEL =
            Pattern.compile("\\d{1,2}\\s*(?:h|:|horas?|[ap]\\.?m\\b)|sem horario|with no time|without a time|unscheduled");

    /** Each date with same-titled activities that every label picks one of. */
    private static List<Map.Entry<String, List<SameDayActivity>>> offeredTwins(
            List<Object> itinerary, List<String> labels) {
        var offered = new ArrayList<Map.Entry<String, List<SameDayActivity>>>();
        if (labels.size() < 2) return offered;
        for (var d : itinerary) {
            if (!(d instanceof Map<?, ?> day)) continue;
            String date = String.valueOf(day.get("date"));
            for (var same : twinsOn(itinerary, date).values())
                if (same.size() > 1
                        && labels.stream()
                                .allMatch(
                                        l -> same.stream().anyMatch(a -> identified(a, normalize(l)))))
                    offered.add(Map.entry(date, same));
        }
        return offered;
    }
}
