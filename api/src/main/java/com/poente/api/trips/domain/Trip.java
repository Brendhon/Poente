package com.poente.api.trips.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/** Single-owner trip; text fields are stripped and validated on construction. */
public record Trip(
        UUID id,
        UUID ownerUserId,
        String name,
        String description,
        TripCountry country,
        List<String> destinations,
        LocalDate startDate,
        LocalDate endDate,
        TripProfile profile,
        Instant createdAt,
        Instant updatedAt,
        String defaultCurrency) {

    public static final int NAME_MIN_LENGTH = 3;
    public static final int NAME_MAX_LENGTH = 100;
    public static final int DESCRIPTION_MIN_LENGTH = 10;
    public static final int DESCRIPTION_MAX_LENGTH = 1000;
    public static final int DESTINATIONS_MAX_COUNT = 20;
    public static final int DESTINATION_MAX_LENGTH = 100;

    public Trip {
        Objects.requireNonNull(id, "id must not be null");
        Objects.requireNonNull(ownerUserId, "ownerUserId must not be null");
        Objects.requireNonNull(createdAt, "createdAt must not be null");
        Objects.requireNonNull(updatedAt, "updatedAt must not be null");

        name = name == null ? "" : name.strip();
        if (name.length() < NAME_MIN_LENGTH || name.length() > NAME_MAX_LENGTH) {
            throw new InvalidTripException(
                    "name must be between " + NAME_MIN_LENGTH + " and " + NAME_MAX_LENGTH + " characters");
        }

        description = description == null || description.isBlank() ? null : description.strip();
        if (description != null
                && (description.length() < DESCRIPTION_MIN_LENGTH || description.length() > DESCRIPTION_MAX_LENGTH)) {
            throw new InvalidTripException("description must be between " + DESCRIPTION_MIN_LENGTH + " and "
                    + DESCRIPTION_MAX_LENGTH + " characters when provided");
        }

        if (country == null) {
            throw new InvalidTripException("country is required");
        }

        destinations = normalizeDestinations(destinations);

        if (startDate == null || endDate == null) {
            throw new InvalidTripException("startDate and endDate are required");
        }
        if (endDate.isBefore(startDate)) {
            throw new InvalidTripException("endDate must be on or after startDate");
        }
        defaultCurrency = TripBudget.currency(defaultCurrency == null ? TripBudget.DEFAULT_CURRENCY : defaultCurrency).getCurrencyCode();
        profile = profile == null ? TripProfile.empty() : profile;
    }

    public int currencyFractionDigits() {
        return TripBudget.currency(defaultCurrency).getDefaultFractionDigits();
    }

    public TripStatus status(LocalDate today) {
        return TripStatus.of(startDate, endDate, today);
    }

    /** Returns a copy with every editable field replaced, keeping identity, owner, and creation time. */
    public Trip withDetails(
            String newName,
            String newDescription,
            TripCountry newCountry,
            List<String> newDestinations,
            LocalDate newStartDate,
            LocalDate newEndDate,
            TripProfile newProfile,
            Instant now,
            String currency) {
        return new Trip(
                id,
                ownerUserId,
                newName,
                newDescription,
                newCountry,
                newDestinations,
                newStartDate,
                newEndDate,
                newProfile,
                createdAt,
                now,
                currency);
    }

    private static List<String> normalizeDestinations(List<String> raw) {
        if (raw == null) {
            return List.of();
        }
        if (raw.size() > DESTINATIONS_MAX_COUNT) {
            throw new InvalidTripException("destinations must contain at most " + DESTINATIONS_MAX_COUNT + " items");
        }
        return raw.stream()
                .map(destination -> {
                    String value = destination == null ? "" : destination.strip();
                    if (value.isEmpty() || value.length() > DESTINATION_MAX_LENGTH) {
                        throw new InvalidTripException(
                                "each destination must be between 1 and " + DESTINATION_MAX_LENGTH + " characters");
                    }
                    return value;
                })
                .toList();
    }
}
