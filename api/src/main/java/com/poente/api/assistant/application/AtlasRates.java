package com.poente.api.assistant.application;

import com.poente.api.assistant.application.port.UsageMeter.Usage;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configured provider prices in USD, each valid from its {@code effectiveFrom} UTC date until a
 * later entry replaces it. Reasoning tokens are billed at the output price, as Gemini bills them.
 * Costs computed from these rates are estimates: the provider's invoice is authoritative.
 */
@ConfigurationProperties("app.atlas.rates")
public record AtlasRates(List<ModelRate> models, List<SearchRate> searches) {
    private static final BigDecimal MILLION = BigDecimal.valueOf(1_000_000);
    private static final BigDecimal THOUSAND = BigDecimal.valueOf(1_000);

    public record ModelRate(
            String model,
            LocalDate effectiveFrom,
            BigDecimal inputPerMillion,
            BigDecimal outputPerMillion) {}

    public record SearchRate(LocalDate effectiveFrom, BigDecimal perThousand) {}

    public AtlasRates {
        models = models == null ? List.of() : List.copyOf(models);
        searches = searches == null ? List.of() : List.copyOf(searches);
        for (var r : models)
            if (r.model() == null
                    || r.model().isBlank()
                    || r.effectiveFrom() == null
                    || negative(r.inputPerMillion())
                    || negative(r.outputPerMillion()))
                throw new IllegalArgumentException("Invalid Atlas model rate");
        for (var r : searches)
            if (r.effectiveFrom() == null || negative(r.perThousand()))
                throw new IllegalArgumentException("Invalid Atlas search rate");
        // Two prices for one model on one date would make the estimate depend on list order.
        if (models.stream().map(r -> r.model() + " " + r.effectiveFrom()).distinct().count()
                        != models.size()
                || searches.stream().map(SearchRate::effectiveFrom).distinct().count()
                        != searches.size())
            throw new IllegalArgumentException("Duplicate Atlas rate date");
    }

    private static boolean negative(BigDecimal value) {
        return value == null || value.signum() < 0;
    }

    /**
     * Estimated USD cost of one call made at {@code at}, or {@code null} when no configured rate
     * covers its model, or its searches, on that date.
     */
    public BigDecimal estimate(Usage usage, Instant at) {
        LocalDate day = at.atZone(ZoneOffset.UTC).toLocalDate();
        var model =
                current(
                        models.stream().filter(r -> r.model().equals(usage.model())).toList(),
                        ModelRate::effectiveFrom,
                        day);
        if (model.isEmpty()) return null;
        BigDecimal cost =
                model.get()
                        .inputPerMillion()
                        .multiply(BigDecimal.valueOf(tokens(usage.inputTokens())))
                        .add(
                                model.get()
                                        .outputPerMillion()
                                        .multiply(
                                                BigDecimal.valueOf(
                                                        tokens(usage.outputTokens())
                                                                + tokens(usage.reasoningTokens()))))
                        .divide(MILLION, 10, RoundingMode.HALF_UP);
        if (usage.searches() > 0) {
            var search = current(searches, SearchRate::effectiveFrom, day);
            if (search.isEmpty()) return null;
            cost =
                    cost.add(
                            search.get()
                                    .perThousand()
                                    .multiply(BigDecimal.valueOf(usage.searches()))
                                    .divide(THOUSAND, 10, RoundingMode.HALF_UP));
        }
        return cost.stripTrailingZeros();
    }

    private static long tokens(Integer count) {
        return count == null ? 0 : count;
    }

    private static <T> Optional<T> current(
            List<T> rates, Function<T, LocalDate> from, LocalDate day) {
        return rates.stream()
                .filter(r -> !from.apply(r).isAfter(day))
                .max(Comparator.comparing(from));
    }
}
