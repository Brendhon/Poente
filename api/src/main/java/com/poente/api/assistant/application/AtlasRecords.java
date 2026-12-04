package com.poente.api.assistant.application;

import com.poente.api.trips.application.TripDetails;
import com.poente.api.trips.domain.*;
import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
class AtlasRecords {
    private final ObjectMapper json;

    AtlasRecords(ObjectMapper json) {
        this.json = json;
    }

    /** A day's activities: banners, then untimed, then timed. */
    static Stream<Activity> dayActivities(ItineraryDay d) {
        return Stream.of(
                        d.banners().stream(),
                        d.untimedItems().stream(),
                        d.timedItems().stream().map(ScheduledActivity::activity))
                .flatMap(s -> s);
    }

    /** Slots left on the trip once its named travelers fill theirs. */
    static int remainingTravelerCapacity(TripProfile profile, int named) {
        return TripProfile.TRAVELER_COUNT_MAX - Objects.requireNonNullElse(profile.effectiveTravelerCount(named), 0);
    }

    /** Removes an optional boolean argument, rejecting any other type. */
    static boolean flag(ObjectNode args, String name) {
        var value = args.remove(name);
        if (value != null && !value.isBoolean()) throw new IllegalArgumentException("Invalid " + name);
        return value != null && value.asBoolean();
    }

    static void requireExactCost(JsonNode cost) {
        boolean exact = cost != null
                && cost.isObject()
                && cost.size() == 2
                && cost.path("amount").isString()
                && cost.path("currency").isString();
        if (!exact) throw new IllegalArgumentException("Provide an exact cost in the trip currency");
    }

    /** A recorded amount in the trip currency, at the currency's scale. */
    static TripBudget.Cost cost(BigDecimal amount, Trip scope) {
        return new TripBudget.Cost(
                amount.setScale(scope.currencyFractionDigits()).toPlainString(), scope.defaultCurrency());
    }

    static UUID id(ObjectNode a) {
        return UUID.fromString(a.required("activityId").asString());
    }

    static UUID expenseId(ObjectNode a) {
        return UUID.fromString(a.required("expenseId").asString());
    }

    private static List<String> fields(Class<?> type) {
        return Arrays.stream(type.getRecordComponents()).map(RecordComponent::getName).toList();
    }

    ObjectNode editable(Object data, Class<?> type) {
        ObjectNode n = json.valueToTree(data);
        n.retain(fields(type));
        return n;
    }

    /** A trip's editable fields without its currency, which only trip settings change. */
    ObjectNode tripDetails(Object trip) {
        var n = editable(trip, TripDetails.class);
        n.remove("defaultCurrency");
        return n;
    }

    static ObjectNode merge(ObjectNode before, ObjectNode patch, Class<?> type) {
        var allowed = fields(type);
        var result = before.deepCopy();
        for (var e : patch.properties()) {
            if (!allowed.contains(e.getKey()) || e.getKey().equals("onboardingAction"))
                throw new IllegalArgumentException();
            if (e.getValue().isObject() && result.path(e.getKey()).isObject()) {
                var nested = (ObjectNode) result.get(e.getKey());
                nested.setAll((ObjectNode) e.getValue());
            } else result.set(e.getKey(), e.getValue());
        }
        return result;
    }

    /**
     * Trip fields spelled for the planner. A holder class because Capability constants cannot read
     * AtlasActions statics during enum initialization.
     */
    static final class TripFields {
        static final String DETAILS =
                "description (10 a 1000 caracteres),profile:{travelerCount (vagas sem nome, 1-99 ou null),groupComposition ("
                        + names(GroupComposition.values())
                        + "),budgetTier ("
                        + names(BudgetTier.values())
                        + "),pace ("
                        + names(TripPace.values())
                        + "),tripInterests (lista),groupConstraints (texto livre: alergias,"
                        + " restrições)}";

        private static String names(Enum<?>[] values) {
            return Arrays.stream(values).map(Enum::name).collect(Collectors.joining(","));
        }
    }
}
