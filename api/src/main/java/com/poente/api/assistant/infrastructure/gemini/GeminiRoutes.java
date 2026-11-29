package com.poente.api.assistant.infrastructure.gemini;

import com.poente.api.assistant.application.port.AiMode;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import java.util.*;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The model and thinking level each Atlas operation runs on. {@code routes} names every
 * operation; {@code deep} overrides only PLAN and REPLY for a DEEP turn, and an empty one hides
 * that mode.
 */
@ConfigurationProperties("app.gemini")
public record GeminiRoutes(
        String apiKey, Map<Operation, Route> routes, Map<Operation, Route> deep) {

    /** A blank thinking level keeps the model's default. */
    public record Route(String model, String thinkingLevel) {
        public Route {
            model = model == null ? "" : model.strip();
            thinkingLevel = thinkingLevel == null ? "" : thinkingLevel.strip();
        }
    }

    private static final Set<Operation> DEEP_OPERATIONS =
            EnumSet.of(Operation.PLAN, Operation.REPLY);

    public GeminiRoutes {
        apiKey = apiKey == null ? "" : apiKey.strip();
        var named = new EnumMap<Operation, Route>(Operation.class);
        for (var operation : Operation.values()) {
            var route = routes == null ? null : routes.get(operation);
            if (route == null || route.model().isBlank())
                throw new IllegalStateException("Missing Gemini route for " + operation);
            named.put(operation, route);
        }
        routes = Map.copyOf(named);
        var kept = new EnumMap<Operation, Route>(Operation.class);
        if (deep != null)
            for (var entry : deep.entrySet()) {
                if (!DEEP_OPERATIONS.contains(entry.getKey()))
                    throw new IllegalStateException(
                            "The deep mode overrides only PLAN and REPLY, not " + entry.getKey());
                // A blank model turns that override off.
                if (entry.getValue() != null && !entry.getValue().model().isBlank())
                    kept.put(entry.getKey(), entry.getValue());
            }
        // One deep override serves both, so a deep turn never answers on a fast reply route.
        if (kept.size() == 1) {
            var only = kept.values().iterator().next();
            for (var operation : DEEP_OPERATIONS) kept.putIfAbsent(operation, only);
        }
        deep = Map.copyOf(kept);
    }

    /** Every operation on one model with its default thinking, for tests. */
    static GeminiRoutes uniform(String model) {
        var routes = new EnumMap<Operation, Route>(Operation.class);
        for (var operation : Operation.values()) routes.put(operation, new Route(model, ""));
        return new GeminiRoutes("", routes, Map.of());
    }

    boolean deepAvailable() {
        return !deep.isEmpty();
    }

    Route route(Operation operation, AiMode mode) {
        if (mode == AiMode.DEEP && deep.containsKey(operation)) return deep.get(operation);
        return routes.get(operation);
    }
}
