package com.poente.api.trips.domain;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

public record TripTraveler(UUID id, UUID tripId, Details details, Instant createdAt) {

    public record Details(String name, String ageGroup, String notes) {
        public static final int NAME_MAX_LENGTH = 100;
        public static final int NOTES_MAX_LENGTH = 500;
        private static final Set<String> AGE_GROUPS = Set.of("child", "teen", "adult", "older_adult");

        public Details {
            name = name == null ? "" : name.strip();
            if (name.isEmpty() || name.length() > NAME_MAX_LENGTH) {
                throw new InvalidTripException("Traveler name must contain between 1 and 100 characters");
            }
            if (ageGroup != null && !AGE_GROUPS.contains(ageGroup)) {
                throw new InvalidTripException("Invalid traveler age group");
            }
            notes = notes == null || notes.isBlank() ? null : notes.strip();
            if (notes != null && notes.length() > NOTES_MAX_LENGTH) {
                throw new InvalidTripException("Traveler notes must not exceed 500 characters");
            }
        }
    }
}
