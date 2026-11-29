package com.poente.api.assistant.application.port;

import java.util.function.Supplier;

/**
 * Speed or depth a traveler picks per message; the provider maps each to its own models. Held per
 * thread for one turn so every planner and reply call picks it up without threading a parameter.
 */
public enum AiMode {
    FAST,
    DEEP;

    private static final ThreadLocal<AiMode> CURRENT = new ThreadLocal<>();

    public static AiMode current() {
        var mode = CURRENT.get();
        return mode == null ? FAST : mode;
    }

    public static <T> T using(AiMode mode, Supplier<T> work) {
        var previous = CURRENT.get();
        CURRENT.set(mode);
        try {
            return work.get();
        } finally {
            if (previous == null) CURRENT.remove();
            else CURRENT.set(previous);
        }
    }
}
