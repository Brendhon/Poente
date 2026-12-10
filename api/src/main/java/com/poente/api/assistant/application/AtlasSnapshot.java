package com.poente.api.assistant.application;

import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.auth.domain.MobilityAccessibility;
import com.poente.api.auth.domain.port.UserProfileRepository;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.trips.domain.*;
import com.poente.api.trips.domain.port.*;
import java.text.Normalizer;
import java.time.*;
import java.time.format.TextStyle;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Component
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class AtlasSnapshot {
    private final TripRepository trips;
    private final ActivityRepository activities;
    private final TripExpenseRepository expenses;
    private final UserProfileRepository profiles;
    private final Clock clock;
    private final TripTravelerRepository travelers;

    public AtlasSnapshot(
            TripRepository trips,
            ActivityRepository activities,
            TripExpenseRepository expenses,
            UserProfileRepository profiles,
            TripTravelerRepository travelers,
            Clock clock) {
        this.trips = trips;
        this.activities = activities;
        this.expenses = expenses;
        this.profiles = profiles;
        this.clock = clock;
        this.travelers = travelers;
    }

    private static String withoutAccents(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
    }

    private static void field(StringBuilder out, String name, Object value) {
        if (value != null && !(value instanceof Collection<?> c && c.isEmpty()))
            out.append(name).append('=').append(value).append('\n');
    }

    /** The day or activity the traveler asked from, as live context for one turn. */
    public record Focus(LocalDate date, UUID activityId) {}

    /**
     * Checks a focus before its turn is stored: it needs a trip, a date inside the trip and an
     * activity of that trip.
     */
    public void check(UUID owner, UUID tripId, Focus focus) {
        if (focus == null) return;
        if (tripId == null || focus.date() == null && focus.activityId() == null)
            throw new IllegalArgumentException("Invalid focus");
        var trip =
                trips.findByIdAndOwner(tripId, owner)
                        .orElseThrow(
                                () ->
                                        new ConversationFailure(
                                                ConversationFailure.Reason.NOT_FOUND));
        if (focus.date() != null
                && (focus.date().isBefore(trip.startDate())
                        || focus.date().isAfter(trip.endDate())))
            throw new IllegalArgumentException("Invalid focus");
        if (focus.activityId() != null
                && activities.findAllByTripId(tripId).stream()
                        .noneMatch(a -> a.id().equals(focus.activityId())))
            throw new ConversationFailure(ConversationFailure.Reason.NOT_FOUND);
    }

    public String build(UUID owner, UUID tripId, String question) {
        return build(owner, tripId, question, null);
    }

    public String build(UUID owner, UUID tripId, String question, Focus focus) {
        var out = new StringBuilder();
        profiles.findByUserId(owner)
                .ifPresent(
                        p -> {
                            if (p.birthDate() != null)
                                field(
                                        out,
                                        "idade",
                                        Period.between(p.birthDate(), LocalDate.now(clock))
                                                .getYears());
                            if (p.mobilityAccessibility() != MobilityAccessibility.NONE)
                                field(out, "mobilidade", p.mobilityAccessibility());
                            field(out, "acessibilidade", p.mobilityAccessibilityNote());
                            field(out, "interesses", p.travelInterests());
                            field(out, "ritmo", p.preferredPace());
                        });
        if (tripId == null) return out.toString();
        var trip =
                trips.findByIdAndOwner(tripId, owner)
                        .orElseThrow(
                                () ->
                                        new ConversationFailure(
                                                ConversationFailure.Reason.NOT_FOUND));
        field(out, "viagem", trip.name());
        field(out, "descrição", trip.description());
        field(out, "país", trip.country().name());
        field(out, "destinos", trip.destinations());
        field(out, "período", trip.startDate() + " / " + trip.endDate());
        var profile = trip.profile();
        var roster = travelers.findAll(tripId);
        var travelerCount = profile.effectiveTravelerCount(roster.size());
        field(out, "total de viajantes", travelerCount);
        field(out, "viajantes sem nome", profile.travelerCount());
        for (var traveler : roster) {
            var details = traveler.details();
            field(out, "viajante " + traveler.id(), details.name());
            field(out, "faixa etária", details.ageGroup());
            field(out, "notas do viajante", details.notes());
            field(out, "ritmo do viajante", details.preferredPace());
            field(out, "mobilidade do viajante", details.mobilityAccessibility());
            if (!details.travelInterests().isEmpty()) field(out, "interesses do viajante", details.travelInterests());
        }
        field(out, "grupo", profile.groupComposition());
        field(out, "orçamento", profile.budgetTier());
        field(out, "ritmo do grupo", profile.pace());
        field(out, "interesses do grupo", profile.tripInterests());
        field(out, "restrições", profile.groupConstraints());
        String query = question.toLowerCase(Locale.ROOT);
        var words = new HashSet<>(Arrays.asList(withoutAccents(query).split("[^\\p{L}\\p{N}]+")));
        Set<DayOfWeek> weekdays = EnumSet.noneOf(DayOfWeek.class);
        for (var locale : SupportedLocale.values()) {
            for (var day : DayOfWeek.values()) {
                var name = day.getDisplayName(TextStyle.FULL, Locale.forLanguageTag(locale.code()));
                if (words.contains(withoutAccents(name.toLowerCase(Locale.ROOT)).split("-")[0])) weekdays.add(day);
            }
        }
        var dates = new HashSet<LocalDate>();
        var dateMatches =
                Pattern.compile("\\b\\d{4}-\\d{2}-\\d{2}\\b").matcher(query);
        while (dateMatches.find())
            try {
                dates.add(LocalDate.parse(dateMatches.group()));
            } catch (DateTimeException ignored) {
            }
        var all = activities.findAllByTripId(tripId);
        var tripExpenses = expenses.findAllByTripId(tripId);
        var budget = TripBudget.calculate(trip, all, tripExpenses, roster.size());
        field(out, "moeda do orçamento", budget.currency());
        boolean hasCosts = !tripExpenses.isEmpty() || all.stream().anyMatch(activity -> activity.costAmount() != null);
        field(out, "total estimado dos itens com valor informado",
                hasCosts ? budget.total() + " " + budget.currency() : "sem valores informados");
        if (hasCosts && travelerCount != null) {
            field(out, "média estimada por pessoa", budget.averagePerTraveler() + " " + budget.currency());
        }
        if (!tripExpenses.isEmpty()) {
            out.append("custos gerais:\n");
            for (var expense : tripExpenses) {
                out.append("- ")
                        .append(expense.title())
                        .append(" [")
                        .append(expense.category().wireValue())
                        .append("] ")
                        .append(
                                expense.costAmount()
                                        .setScale(trip.currencyFractionDigits())
                                        .toPlainString())
                        .append('\n');
            }
        }
        if (focus != null) {
            if (focus.date() != null) {
                field(out, "foco", "dia " + focus.date());
                dates.add(focus.date());
            }
            for (var a : all)
                if (a.id().equals(focus.activityId())) {
                    field(
                            out,
                            "foco",
                            "atividade "
                                    + a.title()
                                    + " "
                                    + a.startDate()
                                    + (a.startTime() == null ? "" : " " + a.startTime()));
                    dates.add(a.startDate());
                }
        }
        var sorted = new ArrayList<>(all);
        sorted.sort(
                Comparator.comparing(
                                (Activity a) ->
                                        dates.stream().noneMatch(a::coversDate)
                                                && weekdays.stream()
                                                        .noneMatch(
                                                                day ->
                                                                        a.coversDate(
                                                                                a.startDate()
                                                                                        .with(
                                                                                                java
                                                                                                        .time
                                                                                                        .temporal
                                                                                                        .TemporalAdjusters
                                                                                                        .nextOrSame(
                                                                                                                day)))))
                        .thenComparing(Activity::startDate)
                        .thenComparing(
                                Activity::startTime,
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Activity::id));
        int agendaStart = out.length();
        LocalDate previous = null;
        for (var a : sorted) {
            String row =
                    (a.startDate().equals(previous) ? "" : a.startDate() + "\n")
                            + (a.isMultiDay() ? "até " + a.endDate() + " " : "")
                            + (a.startTime() == null ? "" : a.startTime() + " ")
                            + (a.endTime() == null ? "" : a.endTime() + " ")
                            + a.title()
                            + " [" + a.status().wireValue() + "]"
                            + (a.costAmount() == null ? "" : " custo " + a.costAmount().toPlainString())
                            + "\n";
            if (out.length() - agendaStart + row.length() > 2400) {
                out.append(
                        "Agenda parcial. Outros compromissos podem ocupar os horários omitidos.");
                break;
            }
            out.append(row);
            previous = a.startDate();
        }
        return out.toString();
    }
}
