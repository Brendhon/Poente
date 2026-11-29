package com.poente.api.assistant.application;

import static org.assertj.core.api.Assertions.*;

import com.poente.api.assistant.application.AtlasRates.ModelRate;
import com.poente.api.assistant.application.AtlasRates.SearchRate;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import com.poente.api.assistant.application.port.UsageMeter.Usage;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class AtlasRatesTest {
    private static final AtlasRates RATES =
            new AtlasRates(
                    List.of(
                            new ModelRate(
                                    "flash",
                                    LocalDate.parse("2026-01-01"),
                                    new BigDecimal("1"),
                                    new BigDecimal("4")),
                            new ModelRate(
                                    "flash",
                                    LocalDate.parse("2026-06-01"),
                                    new BigDecimal("2"),
                                    new BigDecimal("8"))),
                    List.of(new SearchRate(LocalDate.parse("2026-03-01"), new BigDecimal("14"))));

    private static Usage call(String model, int in, int out, Integer reasoning, int searches) {
        return new Usage(Operation.REPLY, model, in, out, reasoning, 10, searches, null);
    }

    @Test
    void appliesTheLatestRateInEffectOnTheCallDate() {
        var usage = call("flash", 1_000_000, 0, null, 0);
        assertThat(RATES.estimate(usage, Instant.parse("2026-05-31T23:59:59Z")))
                .isEqualByComparingTo("1");
        assertThat(RATES.estimate(usage, Instant.parse("2026-06-01T00:00:00Z")))
                .isEqualByComparingTo("2");
        assertThat(RATES.estimate(usage, Instant.parse("2025-12-31T12:00:00Z"))).isNull();
    }

    @Test
    void billsReasoningAsOutputAndSearchesPerThousand() {
        var at = Instant.parse("2026-04-01T12:00:00Z");
        assertThat(RATES.estimate(call("flash", 0, 500_000, 500_000, 0), at))
                .isEqualByComparingTo("4");
        assertThat(RATES.estimate(call("flash", 0, 0, null, 2), at)).isEqualByComparingTo("0.028");
        // A search before any search rate has no estimate, nor does an unknown model.
        assertThat(RATES.estimate(call("flash", 0, 0, null, 1), Instant.parse("2026-02-01T00:00:00Z")))
                .isNull();
        assertThat(RATES.estimate(call("pro", 10, 10, null, 0), at)).isNull();
    }

    @Test
    void rejectsInvalidRatesAndAcceptsAnEmptyConfiguration() {
        assertThatIllegalArgumentException()
                .isThrownBy(
                        () ->
                                new AtlasRates(
                                        List.of(
                                                new ModelRate(
                                                        "flash",
                                                        LocalDate.parse("2026-01-01"),
                                                        new BigDecimal("-1"),
                                                        BigDecimal.ONE)),
                                        List.of()));
        var sameDay = new SearchRate(LocalDate.parse("2026-01-01"), BigDecimal.ONE);
        assertThatIllegalArgumentException()
                .isThrownBy(() -> new AtlasRates(List.of(), List.of(sameDay, sameDay)));
        assertThat(new AtlasRates(null, null).estimate(call("flash", 1, 1, null, 0), Instant.now()))
                .isNull();
    }
}
