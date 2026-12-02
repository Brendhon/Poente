package com.poente.api.trips.domain;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record TripTraveler(UUID id, UUID tripId, Details details, Instant createdAt, UUID personKey) {

    public TripTraveler(UUID id, UUID tripId, Details details, Instant createdAt) {
        this(id, tripId, details, createdAt, null);
    }

    public UUID identity() {
        return personKey == null ? id : personKey;
    }

    public record Details(String name, String ageGroup, String notes, String preferredPace,
            String mobilityAccessibility, List<String> travelInterests) {

        public Details(String name, String ageGroup, String notes) {
            this(name, ageGroup, notes, null, null, List.of());
        }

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
            if (preferredPace != null && !Set.of("relaxed", "balanced", "intense").contains(preferredPace)) {
                throw new InvalidTripException("Invalid traveler pace");
            }
            if (mobilityAccessibility != null && !Set.of("limited_walking", "wheelchair", "stroller", "other")
                    .contains(mobilityAccessibility)) {
                throw new InvalidTripException("Invalid traveler mobility preference");
            }
            travelInterests = TripProfile.normalizeInterests(travelInterests);
            notes = notes == null || notes.isBlank() ? null : notes.strip();
            if (notes != null && notes.length() > NOTES_MAX_LENGTH) {
                throw new InvalidTripException("Traveler notes must not exceed 500 characters");
            }
        }
    }
}
