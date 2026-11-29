package com.poente.api.assistant.application;

import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.UsageMeter;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Collects the provider calls of the Atlas operation running on the current thread. A turn runs
 * synchronously on the request thread, so a thread-scoped list ties each call to its turn without
 * threading usage through every {@link AiProvider} result. Calls outside {@link #start()} and
 * {@link #drain()} are not collected.
 */
@Component
public class AtlasMeter implements UsageMeter {
    private final ThreadLocal<List<Usage>> calls = new ThreadLocal<>();

    void start() {
        calls.set(new ArrayList<>());
    }

    @Override
    public void record(Usage usage) {
        var list = calls.get();
        if (list != null) list.add(usage);
    }

    /** Marks the turn's last PLAN call as the one whose plan never validated. */
    void flagInvalidPlan() {
        var list = calls.get();
        if (list == null) return;
        for (int i = list.size() - 1; i >= 0; i--) {
            if (list.get(i).operation() == AiProvider.Operation.PLAN) {
                list.set(i, list.get(i).withFailure(Failure.INVALID_PLAN));
                return;
            }
        }
    }

    /** Returns the collected calls and stops collecting. */
    List<Usage> drain() {
        var list = calls.get();
        calls.remove();
        return list == null ? List.of() : list;
    }
}
