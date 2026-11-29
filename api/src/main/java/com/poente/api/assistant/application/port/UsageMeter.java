package com.poente.api.assistant.application.port;

/** Outbound port through which the AI provider reports what each call consumed. */
public interface UsageMeter {

    /** Why a call failed, without the provider's technical message. */
    enum Failure {
        TRUNCATED,
        TIMEOUT,
        PROVIDER,
        INVALID_PLAN
    }

    /**
     * One provider call. Token counts are {@code null} when the provider sent none; {@code failure}
     * is {@code null} for a call that succeeded.
     */
    record Usage(
            AiProvider.Operation operation,
            String model,
            Integer inputTokens,
            Integer outputTokens,
            Integer reasoningTokens,
            long latencyMs,
            int searches,
            Failure failure) {

        public Usage withFailure(Failure failure) {
            return new Usage(
                    operation,
                    model,
                    inputTokens,
                    outputTokens,
                    reasoningTokens,
                    latencyMs,
                    searches,
                    failure);
        }
    }

    void record(Usage usage);
}
