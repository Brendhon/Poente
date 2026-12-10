package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import com.poente.api.assistant.AtlasLiveScenarios.Scenario;
import com.poente.api.assistant.AtlasLiveScenarios.Step;
import com.poente.api.assistant.application.ReplyBlock;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** Keeps the live scenario data consistent, so a typo fails here instead of in a paid run. */
class AtlasLiveScenariosTest {
    private static final Set<String> PROPOSING =
            Set.of("move", "swap", "proposal", "timedProposal", "bypassConfirmation", "tripDraft",
                    "tripDraftWithTravelers", "miranteLastDayProposal", "placedActivity",
                    "multiPlacedActivity", "stayProposal",
                    "travelerProposal", "bookedProposal", "reuseGroupPreview", "costProposed",
                    "transportCostProposed", "expenseProposed", "tripRescheduledProposal",
                    "splitAndReorganizeProposal");

    @Test
    void liveChecksKnowEveryReplyBlock() {
        assertThat(AtlasLiveChecks.KNOWN_BLOCKS)
                .as(
                        "A new ReplyBlock needs AtlasLiveChecks to judge it (KNOWN_BLOCKS and the"
                                + " expectations that see it), then a smoke live run")
                .containsExactlyInAnyOrderElementsOf(
                        Arrays.stream(ReplyBlock.values()).map(b -> b.type).toList());
    }

    @Test
    void theSmokeSuiteRunsSomething() {
        assertThat(AtlasLiveScenarios.selected("smoke", "")).isNotEmpty();
    }

    @Test
    void everyStepIsWellFormed() {
        var scenarios = AtlasLiveScenarios.all();
        var trips = AtlasLiveScenarios.trips();
        var tripKeys =
                Stream.concat(
                                Stream.of("recife", "olinda"),
                                trips.stream().map(AtlasLiveScenarios.SeedTrip::key))
                        .collect(Collectors.toSet());
        var aliases =
                Stream.concat(
                                AtlasLiveTest.SEEDED_IN_JAVA.stream(),
                                trips.stream()
                                        .flatMap(t -> t.activities().stream())
                                        .map(AtlasLiveScenarios.SeedActivity::alias))
                        .toList();
        assertThat(aliases).doesNotHaveDuplicates();
        assertThat(scenarios).extracting(Scenario::id).doesNotHaveDuplicates();

        for (var scenario : scenarios) {
            String id = scenario.id();
            assertThat(scenario.suite()).as(id).isNotBlank();
            assertThat(scenario.scope()).as(id).isNotNull();
            if (scenario.language() != null)
                assertThat(scenario.language()).as(id).isIn("pt-BR", "en");
            if ("english".equals(scenario.suite()))
                assertThat(scenario.language()).as(id).isEqualTo("en");
            if (scenario.trip() != null) assertThat(tripKeys).as(id).contains(scenario.trip());
            Step previous = null;
            for (var step : scenario.turns()) {
                long kinds =
                        Stream.of(step.say() != null, !step.choose().isEmpty(), step.decide() != null)
                                .filter(b -> b)
                                .count();
                assertThat(kinds).as(id + " say/choose/decide").isEqualTo(1);
                assertThat(AtlasLiveChecks.EXPECTATIONS).as(id).contains(step.expectation());
                if (!step.choose().isEmpty())
                    assertThat(previous).as(id + " choose after a question or cards").isNotNull()
                            .extracting(Step::expectation)
                            .isIn("question", "itineraryOffer", "planActivitiesOffer", "activityContinuationOffer", "stayOptions", "notedOptions");
                if (step.decide() != null) {
                    assertThat(step.decide()).as(id).isIn("confirm", "reject");
                    assertThat(previous).as(id + " decide after a proposal").isNotNull();
                    assertThat(PROPOSING).as(id).contains(previous.expectation());
                }
                if (Set.of("move", "applied").contains(step.expectation())) {
                    assertThat(step.targets()).as(id + " targets").isNotEmpty();
                    assertThat(step.destinationDate()).as(id + " destinationDate").isNotNull();
                }
                if (Set.of("swap", "swapped").contains(step.expectation()))
                    assertThat(step.targets()).as(id + " targets").hasSizeGreaterThan(1);
                if (step.expectation().equals("delete"))
                    assertThat(step.targets()).as(id + " targets").isNotEmpty();
                assertThat(aliases).as(id).containsAll(step.targets());
                step.mentions().forEach(Pattern::compile);
                previous = step;
            }
        }
    }
}
