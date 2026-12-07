package com.poente.api.trips.domain;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

/** Trip-scoped activity with validated category, subtype, place snapshot, dates, and optional times. */
public record Activity(
        UUID id,
        UUID tripId,
        ActivityType type,
        String subType,
        String title,
        ActivityPlace place,
        LocalDate startDate,
        LocalDate endDate,
        LocalTime startTime,
        LocalTime endTime,
        String notes,
        ActivityStatus status,
        Instant createdAt,
        Instant updatedAt,
        BigDecimal costAmount,
        Instant placeLookupAttemptedAt) {

    public Activity(
            UUID id,
            UUID tripId,
            ActivityType type,
            String subType,
            String title,
            ActivityPlace place,
            LocalDate startDate,
            LocalDate endDate,
            LocalTime startTime,
            LocalTime endTime,
            String notes,
            ActivityStatus status,
            Instant createdAt,
            Instant updatedAt,
            BigDecimal costAmount) {
        this(
                id,
                tripId,
                type,
                subType,
                title,
                place,
                startDate,
                endDate,
                startTime,
                endTime,
                notes,
                status,
                createdAt,
                updatedAt,
                costAmount,
                null);
    }

    public static final int TITLE_MIN_LENGTH = 1;
    public static final int TITLE_MAX_LENGTH = 200;
    public static final int NOTES_MAX_LENGTH = 2000;

    public Activity {
        status = status == null ? ActivityStatus.IDEA : status;
        Objects.requireNonNull(id, "id must not be null");
        Objects.requireNonNull(tripId, "tripId must not be null");
        Objects.requireNonNull(createdAt, "createdAt must not be null");
        Objects.requireNonNull(updatedAt, "updatedAt must not be null");

        if (type == null) {
            throw new InvalidActivityException("type is required");
        }

        subType = subType == null || subType.isBlank() ? null : subType.strip();
        if (!type.allowsSubType(subType)) {
            throw new InvalidActivityException(
                    "subType '" + subType + "' is not valid for type '" + type.wireValue() + "'");
        }

        title = title == null ? "" : title.strip();
        if (title.length() < TITLE_MIN_LENGTH || title.length() > TITLE_MAX_LENGTH) {
            throw new InvalidActivityException(
                    "title must be between " + TITLE_MIN_LENGTH + " and " + TITLE_MAX_LENGTH + " characters");
        }

        if (startDate == null || endDate == null) {
            throw new InvalidActivityException("startDate and endDate are required");
        }
        if (endDate.isBefore(startDate)) {
            throw new InvalidActivityException("endDate must be on or after startDate");
        }

        startTime = startTime == null ? null : startTime.truncatedTo(ChronoUnit.MINUTES);
        endTime = endTime == null ? null : endTime.truncatedTo(ChronoUnit.MINUTES);
        if (endTime != null && startTime == null) {
            throw new InvalidActivityException("endTime requires startTime");
        }
        if (startDate.equals(endDate) && startTime != null && endTime != null && !endTime.isAfter(startTime)) {
            throw new InvalidActivityException("endTime must be after startTime on the same day");
        }

        notes = notes == null || notes.isBlank() ? null : notes.strip();
        if (notes != null && notes.length() > NOTES_MAX_LENGTH) {
            throw new InvalidActivityException("notes must not exceed " + NOTES_MAX_LENGTH + " characters");
        }
    }

    public Activity withDetails(
            ActivityType newType,
            String newSubType,
            String newTitle,
            ActivityPlace newPlace,
            LocalDate newStartDate,
            LocalDate newEndDate,
            LocalTime newStartTime,
            LocalTime newEndTime,
            String newNotes,
            Instant now,
            BigDecimal newCostAmount) {
        String normalizedNewTitle = newTitle == null ? "" : newTitle.strip();
        Instant nextLookupAttemptedAt;
        if (newPlace != null) {
            nextLookupAttemptedAt = placeLookupAttemptedAt;
        } else if (place != null) {
            // User explicitly unlinked the place; avoid re-attaching it automatically.
            nextLookupAttemptedAt = now;
        } else if (!title.equalsIgnoreCase(normalizedNewTitle) || type != newType) {
            nextLookupAttemptedAt = null;
        } else {
            nextLookupAttemptedAt = placeLookupAttemptedAt;
        }
        return new Activity(
                id,
                tripId,
                newType,
                newSubType,
                newTitle,
                newPlace,
                newStartDate,
                newEndDate,
                newStartTime,
                newEndTime,
                newNotes,
                status,
                createdAt,
                now,
                newCostAmount,
                nextLookupAttemptedAt);
    }

    public Activity withStatus(ActivityStatus newStatus, Instant now) {
        if (status == newStatus) return this;
        return new Activity(
                id,
                tripId,
                type,
                subType,
                title,
                place,
                startDate,
                endDate,
                startTime,
                endTime,
                notes,
                newStatus,
                createdAt,
                now,
                costAmount,
                placeLookupAttemptedAt);
    }

    /** Returns whether this activity is eligible for automatic Google Places lookup. */
    public boolean canEnrichPlace() {
        return place == null
                && placeLookupAttemptedAt == null
                && (type == ActivityType.ACCOMMODATION
                        || type == ActivityType.FOOD
                        || type == ActivityType.LEISURE);
    }

    /** Attaches an automatically looked-up place snapshot and marks the lookup timestamp. */
    public Activity withEnrichedPlace(
            ActivityPlace enrichedPlace, String enrichedSubType, Instant attemptedAt) {
        Objects.requireNonNull(enrichedPlace, "enrichedPlace must not be null");
        Objects.requireNonNull(attemptedAt, "attemptedAt must not be null");
        String resolvedSubType = subType != null
                ? subType
                : (enrichedSubType != null && type.allowsSubType(enrichedSubType) ? enrichedSubType : null);
        return new Activity(
                id,
                tripId,
                type,
                resolvedSubType,
                title,
                enrichedPlace,
                startDate,
                endDate,
                startTime,
                endTime,
                notes,
                status,
                createdAt,
                attemptedAt,
                costAmount,
                attemptedAt);
    }

    /** Records an enrichment lookup attempt when no confident place match was found. */
    public Activity withPlaceLookupAttempted(Instant attemptedAt) {
        Objects.requireNonNull(attemptedAt, "attemptedAt must not be null");
        return new Activity(
                id,
                tripId,
                type,
                subType,
                title,
                place,
                startDate,
                endDate,
                startTime,
                endTime,
                notes,
                status,
                createdAt,
                updatedAt,
                costAmount,
                attemptedAt);
    }

    public void ensureWithinTripDates(LocalDate tripStartDate, LocalDate tripEndDate) {
        if (startDate.isBefore(tripStartDate) || endDate.isAfter(tripEndDate)) {
            throw new InvalidActivityException(
                    "activity dates must stay within trip range [" + tripStartDate + ", " + tripEndDate + "]");
        }
    }

    /** Returns a copy with start and end dates shifted by {@code deltaDays}, preserving times and metadata. */
    public Activity shiftDays(long deltaDays, Instant now) {
        if (deltaDays == 0) {
            return this;
        }
        Objects.requireNonNull(now, "now must not be null");
        return new Activity(
                id,
                tripId,
                type,
                subType,
                title,
                place,
                startDate.plusDays(deltaDays),
                endDate.plusDays(deltaDays),
                startTime,
                endTime,
                notes,
                status,
                createdAt,
                now,
                costAmount,
                placeLookupAttemptedAt);
    }

    public boolean isMultiDay() {
        return endDate.isAfter(startDate);
    }

    public boolean isBannerItem() {
        return isMultiDay() || type == ActivityType.ACCOMMODATION;
    }

    public boolean coversDate(LocalDate date) {
        return !date.isBefore(startDate) && !date.isAfter(endDate);
    }

    public long durationMinutes() {
        if (startTime == null || endTime == null || isBannerItem()) {
            return 0L;
        }
        return Duration.between(startTime, endTime).toMinutes();
    }
}
