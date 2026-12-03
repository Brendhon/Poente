package com.poente.api.trips.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TripExpenseTest {

    private static final Instant NOW = Instant.parse("2030-06-01T12:00:00Z");

    @Test
    void validatesInvariantsAndUpdatesDetails() {
        UUID id = UUID.randomUUID();
        UUID tripId = UUID.randomUUID();
        TripExpense expense = new TripExpense(
                id,
                tripId,
                "  Combustível e pedágios  ",
                ActivityType.TRANSPORTATION,
                new BigDecimal("640.00"),
                "  Ida e volta  ",
                NOW,
                NOW);
        assertThat(expense.title()).isEqualTo("Combustível e pedágios");
        assertThat(expense.notes()).isEqualTo("Ida e volta");

        TripExpense updated = expense.withDetails(
                "Alimentação avulsa",
                ActivityType.FOOD,
                new BigDecimal("450.50"),
                "   ",
                NOW.plusSeconds(60));
        assertThat(updated.title()).isEqualTo("Alimentação avulsa");
        assertThat(updated.category()).isEqualTo(ActivityType.FOOD);
        assertThat(updated.costAmount()).isEqualByComparingTo("450.50");
        assertThat(updated.notes()).isNull();

        assertThatThrownBy(() -> new TripExpense(id, tripId, "   ", ActivityType.OTHER, BigDecimal.TEN, null, NOW, NOW))
                .isInstanceOf(InvalidTripExpenseException.class);
        assertThatThrownBy(() -> new TripExpense(id, tripId, "Seguro", null, BigDecimal.TEN, null, NOW, NOW))
                .isInstanceOf(InvalidTripExpenseException.class);
        assertThatThrownBy(() -> new TripExpense(id, tripId, "Seguro", ActivityType.OTHER, new BigDecimal("-1"), null, NOW, NOW))
                .isInstanceOf(InvalidTripExpenseException.class);
        assertThatThrownBy(() -> new TripExpense(id, tripId, "Seguro", ActivityType.OTHER, BigDecimal.ONE, "x".repeat(2001), NOW, NOW))
                .isInstanceOf(InvalidTripExpenseException.class);
    }

    @Test
    void budgetSumsActivitiesAndGeneralExpensesAcrossHeadcount() {
        UUID tripId = UUID.randomUUID();
        Trip trip = new Trip(
                tripId,
                UUID.randomUUID(),
                "Petrópolis",
                null,
                new TripCountry("BR", "Brasil"),
                List.of("Petrópolis"),
                LocalDate.of(2030, 7, 17),
                LocalDate.of(2030, 7, 21),
                new TripProfile(3, null, null, null, List.of(), null),
                NOW,
                NOW,
                "BRL");
        Activity activity = new Activity(
                UUID.randomUUID(),
                tripId,
                ActivityType.LEISURE,
                null,
                "Museu",
                null,
                LocalDate.of(2030, 7, 18),
                LocalDate.of(2030, 7, 18),
                null,
                null,
                null,
                ActivityStatus.CHOSEN,
                NOW,
                NOW,
                new BigDecimal("260.00"));
        TripExpense expense = new TripExpense(
                UUID.randomUUID(),
                tripId,
                "Combustível e pedágios",
                ActivityType.TRANSPORTATION,
                new BigDecimal("640.00"),
                null,
                NOW,
                NOW);

        TripBudget budget = TripBudget.calculate(trip, List.of(activity), List.of(expense), 0);
        assertThat(budget.currency()).isEqualTo("BRL");
        assertThat(budget.total()).isEqualTo("900.00");
        assertThat(budget.averagePerTraveler()).isEqualTo("300.00");
    }
}
