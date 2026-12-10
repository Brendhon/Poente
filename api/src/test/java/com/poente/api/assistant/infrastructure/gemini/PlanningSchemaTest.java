package com.poente.api.assistant.infrastructure.gemini;

import static org.assertj.core.api.Assertions.*;

import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class PlanningSchemaTest {
    private static final List<Capability> TRIP =
            List.of(
                    Capability.itinerary,
                    Capability.placesText,
                    Capability.updateActivity,
                    Capability.moveActivities);

    private static JsonNode schema(PlanningStage stage, boolean hasPlaceOptions) {
        return JsonMapper.shared()
                .valueToTree(PlanningSchema.forStage(TRIP, hasPlaceOptions, stage));
    }

    private static List<String> variantTypes(JsonNode schema) {
        return schema.path("anyOf").valueStream()
                .map(variant -> variant.at("/properties/type/enum/0").asString())
                .toList();
    }

    @Test
    void intentListsEveryIntent() {
        assertThat(
                        JsonMapper.shared()
                                .valueToTree(PlanningSchema.intent())
                                .at("/properties/intent/enum")
                                .toString())
                .isEqualTo(
                        "[\"GENERAL\",\"MOVE_ACTIVITY\",\"ITINERARY_ADVICE\",\"DESTINATION_INFO\",\"ACTIVITY_COST\"]");
    }

    @Test
    void intentRequiresTheExtraQuestionFlagAfterTheIntent() {
        var schema = JsonMapper.shared().valueToTree(PlanningSchema.intent());
        assertThat(schema.at("/properties/extraQuestion/type").asString()).isEqualTo("boolean");
        assertThat(schema.at("/properties/language/enum").valueStream().map(v -> v.asString()))
                .containsExactly("pt-BR", "en", "undetermined");
        assertThat(schema.path("required").toString()).isEqualTo("[\"extraQuestion\",\"intent\",\"language\"]");
    }

    @Test
    void lookupStagesOnlyReadTheirSource() {
        var itinerary = schema(PlanningStage.ITINERARY_LOOKUP, false);
        assertThat(itinerary.at("/properties/type/enum").toString()).isEqualTo("[\"read\"]");
        assertThat(itinerary.at("/properties/action/enum").toString())
                .isEqualTo("[\"itinerary\"]");
        assertThat(schema(PlanningStage.WEB_LOOKUP, false).at("/properties/action/enum").toString())
                .isEqualTo("[\"webSearch\"]");
    }

    @Test
    void generalOffersOptionsOnlyAfterAPlaceSearch() {
        assertThat(variantTypes(schema(PlanningStage.GENERAL, false)))
                .containsExactly("read", "proposal", "question", "text");
        assertThat(variantTypes(schema(PlanningStage.GENERAL, true)))
                .containsExactly("read", "proposal", "question", "options", "text");
    }

    @Test
    void everyVariantStartsWithItsType() {
        // The first key written must never pick a variant on its own.
        for (var stage : PlanningStage.values()) {
            var schema = schema(stage, true);
            var variants =
                    schema.has("anyOf")
                            ? schema.path("anyOf").valueStream().toList()
                            : List.of(schema);
            assertThat(variants)
                    .allSatisfy(
                            variant ->
                                    assertThat(
                                                    variant.path("properties")
                                                            .properties()
                                                            .iterator()
                                                            .next()
                                                            .getKey())
                                            .isEqualTo("type"));
        }
    }
}
