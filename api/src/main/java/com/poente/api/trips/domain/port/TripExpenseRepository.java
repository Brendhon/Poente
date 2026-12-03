package com.poente.api.trips.domain.port;

import com.poente.api.trips.domain.TripExpense;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** General trip expense persistence port scoped by owning trip. */
public interface TripExpenseRepository {

    List<TripExpense> findAllByTripId(UUID tripId);

    Optional<TripExpense> findByIdAndTripId(UUID expenseId, UUID tripId);

    boolean hasRecordedCosts(UUID tripId);

    void insert(TripExpense expense);

    void update(TripExpense expense);

    boolean delete(UUID tripId, UUID expenseId);
}
