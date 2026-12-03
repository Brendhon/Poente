package com.poente.api.trips.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** General trip-level expense recorded outside the timed itinerary schedule. */
public record TripExpense(
        UUID id,
        UUID tripId,
        String title,
        ActivityType category,
        BigDecimal costAmount,
        String notes,
        Instant createdAt,
        Instant updatedAt) {

    public static final int TITLE_MIN_LENGTH = 1;
    public static final int TITLE_MAX_LENGTH = 200;
    public static final int NOTES_MAX_LENGTH = 2000;

    public TripExpense {
        Objects.requireNonNull(id, "id must not be null");
        Objects.requireNonNull(tripId, "tripId must not be null");
        Objects.requireNonNull(createdAt, "createdAt must not be null");
        Objects.requireNonNull(updatedAt, "updatedAt must not be null");

        title = title == null ? "" : title.strip();
        if (title.length() < TITLE_MIN_LENGTH || title.length() > TITLE_MAX_LENGTH) {
            throw new InvalidTripExpenseException(
                    "title must be between " + TITLE_MIN_LENGTH + " and " + TITLE_MAX_LENGTH + " characters");
        }

        if (category == null) {
            throw new InvalidTripExpenseException("category is required");
        }

        if (costAmount == null || costAmount.compareTo(BigDecimal.ZERO) < 0) {
            throw new InvalidTripExpenseException("costAmount must be a non-negative amount");
        }

        notes = notes == null || notes.isBlank() ? null : notes.strip();
        if (notes != null && notes.length() > NOTES_MAX_LENGTH) {
            throw new InvalidTripExpenseException("notes must not exceed " + NOTES_MAX_LENGTH + " characters");
        }
    }

    public TripExpense withDetails(
            String newTitle,
            ActivityType newCategory,
            BigDecimal newCostAmount,
            String newNotes,
            Instant now) {
        return new TripExpense(id, tripId, newTitle, newCategory, newCostAmount, newNotes, createdAt, now);
    }
}
