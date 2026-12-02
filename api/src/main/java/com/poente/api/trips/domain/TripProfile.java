package com.poente.api.trips.domain;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Optional planning context attached to a trip (party size, composition, budget, pace, interests, constraints). */
public record TripProfile(
        Integer travelerCount,
        GroupComposition groupComposition,
        BudgetTier budgetTier,
        TripPace pace,
        List<String> tripInterests,
        String groupConstraints) {

    public static final int TRAVELER_COUNT_MIN = 1;
    public static final int TRAVELER_COUNT_MAX = 99;
    public static final int MAX_INTERESTS = 20;
    public static final int MAX_INTEREST_LENGTH = 50;
    public static final int MAX_CONSTRAINTS_LENGTH = 500;

    public TripProfile {
        if (travelerCount != null
                && (travelerCount < TRAVELER_COUNT_MIN || travelerCount > TRAVELER_COUNT_MAX)) {
            throw new InvalidTripException(
                    "travelerCount must be between " + TRAVELER_COUNT_MIN + " and " + TRAVELER_COUNT_MAX);
        }
        tripInterests = normalizeInterests(tripInterests);
        groupConstraints = normalizeConstraints(groupConstraints);
    }

    public static TripProfile empty() {
        return new TripProfile(null, null, null, null, List.of(), null);
    }

    public Integer effectiveTravelerCount(int namedCount) {
        if (namedCount == 0) return travelerCount;
        return namedCount + (travelerCount == null ? 0 : travelerCount);
    }

    public void validateTravelerCount(int namedCount) {
        Integer total = effectiveTravelerCount(namedCount);
        if (total != null && total > TRAVELER_COUNT_MAX) {
            throw new InvalidTripException("Total travelers must not exceed " + TRAVELER_COUNT_MAX);
        }
    }

    public TripProfile withTravelerCount(Integer count) {
        return new TripProfile(count, groupComposition, budgetTier, pace, tripInterests, groupConstraints);
    }

    public TripProfile identifyTraveler() {
        if (travelerCount == null) {
            throw new InvalidTripException("There are no unnamed travelers to identify");
        }
        return withTravelerCount(travelerCount == 1 ? null : travelerCount - 1);
    }

    private static List<String> normalizeInterests(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        Set<String> deduplicated = new LinkedHashSet<>();
        for (String item : raw) {
            if (item == null) {
                continue;
            }
            String normalized = item.trim().toLowerCase(Locale.ROOT);
            if (normalized.isEmpty()) {
                continue;
            }
            if (normalized.length() > MAX_INTEREST_LENGTH) {
                throw new InvalidTripException(
                        "each trip interest must not exceed " + MAX_INTEREST_LENGTH + " characters");
            }
            deduplicated.add(normalized);
            if (deduplicated.size() > MAX_INTERESTS) {
                throw new InvalidTripException(
                        "tripInterests must contain at most " + MAX_INTERESTS + " items");
            }
        }
        return List.copyOf(new ArrayList<>(deduplicated));
    }

    private static String normalizeConstraints(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.strip();
        if (trimmed.length() > MAX_CONSTRAINTS_LENGTH) {
            throw new InvalidTripException(
                    "groupConstraints must not exceed " + MAX_CONSTRAINTS_LENGTH + " characters");
        }
        return trimmed;
    }
}
