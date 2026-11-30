package com.poente.api.assistant.application;

import java.util.Locale;

/**
 * Reports what a turn is doing before its text streams. Step codes are part of the SSE contract
 * and name what the traveler waits on, never internal planner stages.
 */
@FunctionalInterface
public interface AtlasProgress {
    enum Step {
        UNDERSTANDING,
        THINKING,
        TRIP,
        PLACES,
        WEB,
        MEMORY,
        WRITING;

        public String code() {
            return name().toLowerCase(Locale.ROOT);
        }
    }

    AtlasProgress NONE = (step, detail) -> {};

    /** {@code detail} is the search the step runs, or null. */
    void report(Step step, String detail);
}
