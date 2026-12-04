package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasRecords.cost;
import static com.poente.api.assistant.application.AtlasRecords.expenseId;
import static com.poente.api.assistant.application.AtlasRecords.merge;
import static com.poente.api.assistant.application.AtlasRecords.requireExactCost;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.GetTripUseCase;
import com.poente.api.trips.application.TripExpensesUseCase;
import com.poente.api.trips.domain.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
class ExpenseCapabilities implements CapabilityHandler {
    private final GetTripUseCase trip;
    private final TripExpensesUseCase tripExpenses;
    private final ObjectMapper json;

    ExpenseCapabilities(
            GetTripUseCase trip,
            TripExpensesUseCase tripExpenses,
            ObjectMapper json) {
        this.trip = trip;
        this.tripExpenses = tripExpenses;
        this.json = json;
    }

    @Override
    public Object read(AuthPrincipal p, UUID t, Command c) {
        if (c.action() != Capability.expenses) throw new IllegalArgumentException();
        return tripExpenses.list(p, t).stream()
                .map(
                        e -> {
                            var item = new LinkedHashMap<String, Object>();
                            item.put("expenseId", e.id());
                            item.put("title", e.title());
                            item.put("category", e.category().wireValue());
                            item.put("costAmount", e.costAmount().stripTrailingZeros().toPlainString());
                            if (e.notes() != null) item.put("notes", e.notes());
                            return item;
                        })
                .toList();
    }

    @Override
    public Preview preview(AuthPrincipal p, UUID t, Command c, ObjectNode patch) {
        if (c.action().readOnly()) throw new IllegalArgumentException();
        ObjectNode before = json.createObjectNode();
        JsonNode after = json.createObjectNode();
        var scope = trip.execute(p, t);
        TripExpense existing = null;
        if (c.action() != Capability.createExpense) {
            existing = tripExpenses.get(p, t, expenseId(patch));
            before = expenseSnapshot(
                    existing.title(),
                    existing.category(),
                    existing.costAmount(),
                    existing.notes(),
                    scope);
            patch.remove("expenseId");
        } else if (patch.has("expenseId")) {
            throw new IllegalArgumentException();
        }
        if (c.action() == Capability.deleteExpense) {
            if (!patch.isEmpty()) throw new IllegalArgumentException("Only expenseId is allowed");
        } else {
            if (c.action() == Capability.createExpense || patch.has("cost")) requireExactCost(patch.get("cost"));
            if (patch.has("category")) {
                try {
                    patch.put("category", ActivityType.fromWire(patch.path("category").asString("")).name());
                } catch (InvalidActivityException invalid) {
                    throw new InvalidTripExpenseException(invalid.getMessage());
                }
            }
            var details =
                    json.treeToValue(
                            merge(before, patch, TripExpensesUseCase.Details.class),
                            TripExpensesUseCase.Details.class);
            if (details.cost() == null || details.cost().amount() == null) {
                throw new InvalidTripExpenseException("cost.amount is required");
            }
            var resolvedAmount = details.cost().resolve(scope.defaultCurrency());
            var checked =
                    new TripExpense(
                            existing == null ? UUID.randomUUID() : existing.id(),
                            t,
                            details.title(),
                            details.category(),
                            resolvedAmount,
                            details.notes(),
                            Instant.EPOCH,
                            Instant.EPOCH);
            after =
                    expenseSnapshot(
                            checked.title(),
                            checked.category(),
                            checked.costAmount(),
                            checked.notes(),
                            scope);
        }
        return new Preview(c, before, after);
    }

    @Override
    public UUID apply(AuthPrincipal p, UUID t, Preview v) {
        var c = v.command();
        switch (c.action()) {
            case createExpense ->
                    tripExpenses.create(
                            p, t, json.treeToValue(v.after(), TripExpensesUseCase.Details.class));
            case updateExpense ->
                    tripExpenses.update(
                            p,
                            t,
                            expenseId(c.args()),
                            json.treeToValue(v.after(), TripExpensesUseCase.Details.class));
            case deleteExpense -> tripExpenses.delete(p, t, expenseId(c.args()));
            default -> throw new IllegalArgumentException();
        }
        return null;
    }

    @Override
    public String target(Command c) {
        return switch (c.action()) {
            case createExpense -> "createExpense:" + UUID.randomUUID();
            case updateExpense, deleteExpense -> expenseId(c.args()).toString();
            default -> c.action().name();
        };
    }

    private ObjectNode expenseSnapshot(
            String title,
            ActivityType category,
            BigDecimal costAmount,
            String notes,
            Trip scope) {
        return json.valueToTree(new TripExpensesUseCase.Details(title, category, cost(costAmount, scope), notes));
    }
}
