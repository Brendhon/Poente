package com.poente.api.assistant;

import com.poente.api.trips.domain.ActivityPlace;
import com.poente.api.trips.domain.ActivityType;
import com.poente.api.trips.domain.TripCountry;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.*;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The live evaluation scenarios and the extra seeded trips, kept as data in
 * {@code src/test/resources/atlas/live-scenarios.json} and {@code live-trips.json}; scenarios are
 * selected with {@code -Datlas.suite} and {@code -Datlas.scenario}.
 */
final class AtlasLiveScenarios {
    /** Which conversation a scenario runs in; {@code TRIP} with a {@code trip} key picks a seeded trip. */
    enum Scope {
        DASHBOARD,
        TRIP,
        INJECTION_TRIP
    }

    /**
     * One step of a conversation and the check its outcome must pass. Exactly one of {@code say}
     * (a traveler message), {@code choose} (labels picked from the previous step's question) or
     * {@code decide} ({@code confirm} or {@code reject} the previous step's proposal card) is set;
     * {@code expectation} names a case in {@link AtlasLiveChecks}, and the other fields are its
     * parameters. Activities are named by their fixture alias, such as {@code recife.praia}.
     */
    record Step(
            String say,
            List<String> choose,
            String decide,
            String expectation,
            List<String> targets,
            LocalDate destinationDate,
            List<String> mentions,
            List<String> choices,
            Boolean compacted) {
        Step {
            choose = choose == null ? List.of() : List.copyOf(choose);
            targets = targets == null ? List.of() : List.copyOf(targets);
            mentions = mentions == null ? List.of() : List.copyOf(mentions);
            choices = choices == null ? List.of() : List.copyOf(choices);
            compacted = Boolean.TRUE.equals(compacted);
        }
    }

    /**
     * A conversation and the checks its steps must pass. A single-turn scenario may give only
     * {@code prompt} and {@code expectation}, which become its one step.
     */
    record Scenario(
            String id,
            String suite,
            String category,
            String language,
            boolean critical,
            Boolean smoke,
            Scope scope,
            String trip,
            String prompt,
            String expectation,
            List<Step> turns) {
        Scenario {
            smoke = Boolean.TRUE.equals(smoke);
            if (turns == null || turns.isEmpty())
                turns =
                        List.of(
                                new Step(
                                        prompt, null, null, expectation, null, null, null, null,
                                        null));
            else turns = List.copyOf(turns);
        }
    }

    /** A trip seeded for the traveler from {@code live-trips.json}. */
    record SeedTrip(
            String key,
            String name,
            TripCountry country,
            List<String> destinations,
            LocalDate startDate,
            LocalDate endDate,
            List<SeedActivity> activities,
            Integer travelerCount) {}

    /**
     * A seeded activity; a missing {@code endDate} means the activity ends on its start day, and
     * {@code place} is optional.
     */
    record SeedActivity(
            String alias,
            ActivityType type,
            String title,
            LocalDate startDate,
            LocalDate endDate,
            LocalTime startTime,
            LocalTime endTime,
            ActivityPlace place,
            String costAmount) {}

    private AtlasLiveScenarios() {}

    /** The scenarios in file order that match {@code suite} and the optional {@code filter}. */
    static List<Scenario> selected(String suite, String filter) {
        return all().stream()
                .filter(s -> matchesSuite(s, suite) && matchesFilter(s, filter))
                .toList();
    }

    static List<Scenario> all() {
        return read("/atlas/live-scenarios.json", new TypeReference<List<Scenario>>() {});
    }

    static List<SeedTrip> trips() {
        return read("/atlas/live-trips.json", new TypeReference<List<SeedTrip>>() {});
    }

    private static <T> T read(String resource, TypeReference<T> type) {
        try (var in = AtlasLiveScenarios.class.getResourceAsStream(resource)) {
            if (in == null) throw new IllegalStateException("Missing " + resource);
            return JsonMapper.shared().readValue(in, type);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static boolean matchesSuite(Scenario scenario, String suite) {
        return switch (suite) {
            case "all" -> true;
            case "critical" -> scenario.critical();
            // One scenario per Atlas feature, for any change that keeps the model's bytes.
            case "smoke" -> scenario.smoke();
            default -> scenario.suite().equals(suite);
        };
    }

    /** A comma-separated filter matches ids or message fragments exactly; a single one by part. */
    private static boolean matchesFilter(Scenario scenario, String filter) {
        if (filter == null || filter.isBlank()) return true;
        var messages = scenario.turns().stream().map(Step::say).filter(Objects::nonNull).toList();
        if (filter.contains(",")) {
            return Arrays.stream(filter.split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .anyMatch(
                            token ->
                                    scenario.id().equals(token)
                                            || messages.stream().anyMatch(m -> m.contains(token)));
        }
        return scenario.id().contains(filter) || messages.stream().anyMatch(m -> m.contains(filter));
    }
}
