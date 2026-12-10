package com.poente.api.assistant.infrastructure.gemini;

import com.poente.api.assistant.Golden;
import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * Pins the schema bytes of every planning stage for the capabilities each scope offers, in the
 * order the planner passes them ({@code AtlasBytesTest} pins that order in the policies).
 */
class PlanningSchemaGoldenTest {
    private static final List<Capability> DASHBOARD =
            capabilities(
                    "profile savedTravelers placesText webSearch createTrip removeSavedTraveler"
                            + " updateProfile");
    private static final List<Capability> TRIP =
            capabilities(
                    "profile trip travelers savedTravelers travelerSources itinerary placesText"
                            + " webSearch lodgingSearch placesNearby previousPlaces updateTrip deleteTrip"
                            + " addTraveler reuseTraveler importTravelers removeSavedTraveler"
                            + " updateTraveler removeTraveler updateProfile createActivity"
                            + " updateActivity deleteActivity expenses createExpense updateExpense"
                            + " deleteExpense moveActivities");

    @Test
    void everyStageForEachScope() {
        // Without a trip the planner only answers or searches the web.
        pin("dashboard", DASHBOARD, PlanningStage.GENERAL, PlanningStage.WEB_LOOKUP);
        pin("trip", TRIP, PlanningStage.values());
    }

    @Test
    void intentSchema() {
        Golden.assertMatches(
                "schema-intent.txt", JsonMapper.shared().writeValueAsString(PlanningSchema.intent()));
    }

    @Test
    void optionsReplySchema() {
        Golden.assertMatches(
                "schema-options-reply.txt",
                JsonMapper.shared().writeValueAsString(PlanningSchema.optionsReply(3)));
    }

    private static void pin(
            String scope, List<Capability> capabilities, PlanningStage... stages) {
        for (var stage : stages) {
            String name = "schema-" + scope + "-" + stage.name().toLowerCase(Locale.ROOT);
            Golden.assertMatches(name + ".txt", schema(capabilities, false, stage));
            // Place options only add a variant to the general stage.
            if (stage == PlanningStage.GENERAL)
                Golden.assertMatches(name + "-options.txt", schema(capabilities, true, stage));
        }
    }

    private static String schema(
            List<Capability> capabilities, boolean hasPlaceOptions, PlanningStage stage) {
        return JsonMapper.shared()
                .writeValueAsString(PlanningSchema.forStage(capabilities, hasPlaceOptions, stage));
    }

    private static List<Capability> capabilities(String names) {
        return Arrays.stream(names.split(" ")).map(Capability::valueOf).toList();
    }
}
