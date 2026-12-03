package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.ActivityType;
import com.poente.api.trips.domain.InvalidTripExpenseException;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripBudget;
import com.poente.api.trips.domain.TripExpense;
import com.poente.api.trips.domain.TripExpenseNotFoundException;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.TripExpenseRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Manages trip-level general expenses scoped to trips owned by the authenticated user. */
@Service
public class TripExpensesUseCase {

    public record Details(String title, ActivityType category, TripBudget.Cost cost, String notes) {}

    private final TripRepository tripRepository;
    private final TripExpenseRepository expenseRepository;
    private final Clock clock;

    public TripExpensesUseCase(
            TripRepository tripRepository, TripExpenseRepository expenseRepository, Clock clock) {
        this.tripRepository = tripRepository;
        this.expenseRepository = expenseRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<TripExpense> list(AuthPrincipal principal, UUID tripId) {
        tripRepository.findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return expenseRepository.findAllByTripId(tripId);
    }

    @Transactional(
            readOnly = true,
            isolation = Isolation.REPEATABLE_READ,
            noRollbackFor = {TripNotFoundException.class, TripExpenseNotFoundException.class})
    public TripExpense get(AuthPrincipal principal, UUID tripId, UUID expenseId) {
        tripRepository.findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return expenseRepository.findByIdAndTripId(expenseId, tripId)
                .orElseThrow(() -> new TripExpenseNotFoundException(expenseId));
    }

    @Transactional
    public TripExpense create(AuthPrincipal principal, UUID tripId, Details details) {
        Trip trip = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Instant now = Instant.now(clock);
        TripExpense expense = new TripExpense(
                UUID.randomUUID(),
                trip.id(),
                details.title(),
                details.category(),
                resolveCost(details.cost(), trip.defaultCurrency()),
                details.notes(),
                now,
                now);
        expenseRepository.insert(expense);
        return expense;
    }

    @Transactional
    public TripExpense update(AuthPrincipal principal, UUID tripId, UUID expenseId, Details details) {
        Trip trip = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        TripExpense existing = expenseRepository.findByIdAndTripId(expenseId, trip.id())
                .orElseThrow(() -> new TripExpenseNotFoundException(expenseId));
        TripExpense updated = existing.withDetails(
                details.title(),
                details.category(),
                resolveCost(details.cost(), trip.defaultCurrency()),
                details.notes(),
                Instant.now(clock));
        expenseRepository.update(updated);
        return updated;
    }

    @Transactional
    public void delete(AuthPrincipal principal, UUID tripId, UUID expenseId) {
        Trip trip = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        if (!expenseRepository.delete(trip.id(), expenseId)) {
            throw new TripExpenseNotFoundException(expenseId);
        }
    }

    private static BigDecimal resolveCost(TripBudget.Cost cost, String tripCurrency) {
        if (cost == null || cost.amount() == null) {
            throw new InvalidTripExpenseException("cost.amount is required");
        }
        return cost.resolve(tripCurrency);
    }
}
