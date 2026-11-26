package com.poente.api.assistant.application.port;

import com.poente.api.assistant.domain.AssistantMessage;
import java.util.List;
import java.util.function.Consumer;

/** Outbound port isolating the AI model provider (e.g. Gemini) from domain and use cases. */
public interface AiProvider {

    /**
     * Streams a reply for the given conversation history.
     *
     * @param messages ordered conversation history ending with the latest user turn
     * @param onToken callback invoked for each streamed text chunk
     * @return full assembled assistant response
     */
    String streamReply(List<AssistantMessage> messages, Consumer<String> onToken);
}
