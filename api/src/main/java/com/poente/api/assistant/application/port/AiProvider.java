package com.poente.api.assistant.application.port;

import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.domain.AssistantMessage;
import java.util.List;
import java.util.function.Consumer;

/** Outbound port isolating the AI model provider (e.g. Gemini) from domain and use cases. */
public interface AiProvider {

    enum Operation {
        REPLY,
        CLASSIFY,
        PLAN,
        COMPACT,
        SEARCH
    }

    enum Intent {
        GENERAL,
        MOVE_ACTIVITY,
        ITINERARY_ADVICE,
        DESTINATION_INFO
    }

    enum PlanningStage {
        GENERAL,
        ITINERARY_LOOKUP,
        WEB_LOOKUP,
        MOVE_DECISION,
        MOVE_RESOLUTION
    }

    record Step(
            String type,
            String action,
            tools.jackson.databind.node.ObjectNode args,
            String text,
            String mode,
            List<String> choices,
            List<String> ids,
            List<com.poente.api.assistant.application.AtlasActions.Command> items) {}

    /** Web-grounded summary for a destination question, with the titles of the cited pages. */
    record Search(String text, List<String> sources) {}

    Intent classify(List<AssistantMessage> messages);

    Search search(String query);

    Step plan(
            String instruction,
            List<AssistantMessage> messages,
            List<Capability> capabilities,
            boolean hasPlaceOptions,
            PlanningStage stage);

    String streamReply(
            Operation operation,
            String instruction,
            List<AssistantMessage> messages,
            int outputTokens,
            Consumer<String> onToken);
}
