package com.poente.api.assistant;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.*;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The live evaluation scenarios, kept as data in
 * {@code src/test/resources/atlas/live-scenarios.json} and selected with {@code -Datlas.suite}
 * and {@code -Datlas.scenario}.
 */
final class AtlasLiveScenarios {
    /** Which conversation a scenario runs in. */
    enum Scope {
        DASHBOARD,
        TRIP,
        INJECTION_TRIP
    }

    /**
     * One traveler message and the check its reply must pass; {@code expectation} names a case in
     * {@link AtlasLiveChecks}.
     */
    record Scenario(
            String id,
            String suite,
            String category,
            boolean critical,
            Scope scope,
            String prompt,
            String expectation) {}

    private AtlasLiveScenarios() {}

    /** The scenarios in file order that match {@code suite} and the optional {@code filter}. */
    static List<Scenario> selected(String suite, String filter) {
        return load().stream()
                .filter(s -> matchesSuite(s, suite) && matchesFilter(s, filter))
                .toList();
    }

    private static List<Scenario> load() {
        try (var in = AtlasLiveScenarios.class.getResourceAsStream("/atlas/live-scenarios.json")) {
            if (in == null) throw new IllegalStateException("Missing atlas/live-scenarios.json");
            return JsonMapper.shared().readValue(in, new TypeReference<List<Scenario>>() {});
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static boolean matchesSuite(Scenario scenario, String suite) {
        return switch (suite) {
            case "all" -> true;
            case "critical" -> scenario.critical();
            default -> scenario.suite().equals(suite);
        };
    }

    /** A comma-separated filter matches ids or prompt fragments exactly; a single one by part. */
    private static boolean matchesFilter(Scenario scenario, String filter) {
        if (filter == null || filter.isBlank()) return true;
        if (filter.contains(",")) {
            return Arrays.stream(filter.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .anyMatch(
                            token ->
                                    scenario.id().equals(token)
                                            || scenario.prompt().contains(token));
        }
        return scenario.id().contains(filter) || scenario.prompt().contains(filter);
    }
}
