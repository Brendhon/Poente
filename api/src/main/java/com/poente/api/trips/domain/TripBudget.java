package com.poente.api.trips.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Currency;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;

public record TripBudget(String currency, String total, String averagePerTraveler) {
    public static final String DEFAULT_CURRENCY = "BRL";
    private static final Pattern AMOUNT = Pattern.compile("[0-9]{1,12}(\\.[0-9]{1,4})?");

    static Currency currency(String code) {
        try {
            var currency = Currency.getInstance(code);
            if (currency.getDefaultFractionDigits() >= 0) return currency;
        } catch (IllegalArgumentException invalid) {
            // Use the same validation error for unknown and non-monetary ISO codes.
        }
        throw new InvalidTripException("defaultCurrency must be an ISO currency with a defined minor unit");
    }

    public static TripBudget calculate(Trip trip, List<Activity> activities, int namedTravelerCount) {
        return calculate(trip, activities, List.of(), namedTravelerCount);
    }

    public static TripBudget calculate(
            Trip trip, List<Activity> activities, List<TripExpense> expenses, int namedTravelerCount) {
        BigDecimal activitiesTotal = activities.stream()
                .map(Activity::costAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal expensesTotal = expenses.stream()
                .map(TripExpense::costAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal total = activitiesTotal.add(expensesTotal);
        int scale = trip.currencyFractionDigits();
        int headcount = Objects.requireNonNullElse(trip.profile().effectiveTravelerCount(namedTravelerCount), 1);
        return new TripBudget(trip.defaultCurrency(), total.setScale(scale).toPlainString(),
                total.divide(BigDecimal.valueOf(Math.max(1, headcount)), scale, RoundingMode.HALF_UP).toPlainString());
    }

    public record Cost(String amount, String currency) {
        public BigDecimal resolve(String tripCurrency) {
            if (!tripCurrency.equals(currency)) {
                try {
                    if (currency == null) throw new InvalidTripException("Currency is missing");
                    TripBudget.currency(currency);
                } catch (InvalidTripException invalid) {
                    throw new InvalidActivityException("cost.currency must be a valid ISO currency");
                }
                throw new CurrencyMismatch();
            }
            if (amount == null) return null;
            if (!AMOUNT.matcher(amount).matches()) {
                throw new InvalidActivityException("cost.amount must be a non-negative decimal with at most 12 integer digits");
            }
            var value = new BigDecimal(amount);
            int scale = TripBudget.currency(tripCurrency).getDefaultFractionDigits();
            if (value.scale() > scale) {
                throw new InvalidActivityException("cost.amount has too many decimal places for " + tripCurrency);
            }
            return value.setScale(scale);
        }
    }

    public static final class CurrencyLocked extends InvalidTripException {
        public CurrencyLocked() {
            super("The trip currency cannot change while activities or expenses have recorded costs");
        }
    }

    public static final class CurrencyMismatch extends InvalidActivityException {
        public CurrencyMismatch() {
            super("The submitted activity cost currency differs from the trip currency");
        }
    }
}
