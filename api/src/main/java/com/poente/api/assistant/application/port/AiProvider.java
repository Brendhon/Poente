package com.poente.api.assistant.application.port;

import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.domain.AssistantMessage;
import com.poente.api.shared.i18n.SupportedLocale;
import java.util.List;
import java.util.function.Consumer;
import tools.jackson.databind.node.ObjectNode;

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
        DESTINATION_INFO,
        ACTIVITY_COST
    }

    /**
     * The turn's intent, and whether the message also asks something the requested change alone
     * does not answer, which then gets its own reply next to the proposal.
     */
    record Classification(Intent intent, boolean extraQuestion, String language) {
        public Classification(Intent intent, boolean extraQuestion) {
            this(intent, extraQuestion, "undetermined");
        }
    }

    enum PlanningStage {
        GENERAL,
        ITINERARY_LOOKUP,
        WEB_LOOKUP
    }

    record Step(
            String type,
            String action,
            ObjectNode args,
            String text,
            String mode,
            List<String> choices,
            List<String> ids,
            List<Command> items) {}

    /**
     * Web-grounded summary for a destination question, with the cited pages and the provider's
     * search suggestions HTML ({@code ""} when absent), which the provider's terms require to be
     * shown with the grounded reply.
     */
    record Search(String text, List<Source> sources, String suggestions) {}

    /** A cited page; {@code url} is the provider's https link, kept exactly as returned. */
    record Source(String title, String url) {}

    /** The most distinct cited pages a search, and a turn's sources block, carry. */
    int SEARCH_SOURCES = 5;

    /**
     * The reply that shows place cards: a short intro, and one note per card in card order saying
     * why that place fits.
     */
    record OptionsReply(String intro, List<String> notes) {}

    /** Whether {@code mode} has its own models; an unsupported mode runs as FAST. */
    default boolean supports(AiMode mode) {
        return mode == AiMode.FAST;
    }

    Classification classify(List<AssistantMessage> messages);

    Search search(String query, SupportedLocale locale);

    Step plan(
            String instruction,
            List<AssistantMessage> messages,
            List<Capability> capabilities,
            boolean hasPlaceOptions,
            PlanningStage stage);

    /** Writes the intro and the {@code cards} notes of a reply that shows place cards. */
    OptionsReply optionsReply(String instruction, List<AssistantMessage> messages, int cards);

    String streamReply(
            Operation operation,
            String instruction,
            List<AssistantMessage> messages,
            int outputTokens,
            Consumer<String> onToken);
}
