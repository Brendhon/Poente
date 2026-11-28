package com.poente.api.assistant.application.port;

import com.poente.api.assistant.domain.AssistantMessage;
import java.util.List;
import java.util.function.Consumer;

/** Outbound port isolating the AI model provider (e.g. Gemini) from domain and use cases. */
public interface AiProvider {

    enum Operation {
        REPLY,
        COMPACT
    }

    String streamReply(
            Operation operation,
            String instruction,
            List<AssistantMessage> messages,
            int outputTokens,
            Consumer<String> onToken);
}
