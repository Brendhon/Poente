package com.poente.api.assistant.application;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;

class AtlasPromptsTest {
    @Test
    void blocksEndWithOneLineBreakAndLinesWithNone() {
        for (var block :
                new String[] {
                    AtlasPrompts.PLANNER_POLICY,
                    AtlasPrompts.ITINERARY_LOOKUP,
                    AtlasPrompts.WEB_LOOKUP,
                    AtlasPrompts.INTENT
                })
            assertThat(block).endsWith("\n").doesNotEndWith("\n\n").doesNotContain("\r");
        for (var line :
                new String[] {
                    AtlasPrompts.SEARCH,
                    AtlasPrompts.REPLY,
                    AtlasPrompts.REPLY_DASHBOARD,
                    AtlasPrompts.REPLY_TRIP,
                    AtlasPrompts.REPLY_OPTIONS,
                    AtlasPrompts.COMPACT
                })
            assertThat(line).isNotBlank().doesNotContain("\n").doesNotContain("\r");
        // The policy ends on the heading the capability list is appended to.
        assertThat(AtlasPrompts.PLANNER_POLICY).endsWith("Capacidades nesta conversa:\n");
    }

    @Test
    void correctionsFillTheirData() {
        assertThat(AtlasPrompts.correction("capability", "itinerary", "args {}"))
                .isEqualTo("Revise a ação itinerary e seus argumentos: args {}");
        assertThat(AtlasPrompts.correction("duplicate", "Praia")).contains("\"Praia\" nesse dia");
        for (var key :
                new String[] {
                    "advice",
                    "confirmation",
                    "ungrounded",
                    "ungrounded_itinerary",
                    "degenerate",
                    "repeated",
                    "format",
                    "move",
                    "same_day_move",
                    "use_move_activities",
                    "duplicate_target",
                    "conflicting_target",
                    "empty_edit",
                    "option_ids",
                    "option_text"
                })
            assertThat(AtlasPrompts.correction(key)).isNotBlank().doesNotContain("%s");
        assertThatThrownBy(() -> AtlasPrompts.correction("unknown"))
                .isInstanceOf(IllegalStateException.class);
    }
}
