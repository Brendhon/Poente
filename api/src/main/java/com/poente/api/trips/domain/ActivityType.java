package com.poente.api.trips.domain;

import java.util.Arrays;
import java.util.Locale;
import java.util.Set;

/** Top-level activity category and its allowed Google Places subtype taxonomy. */
public enum ActivityType {
    ACCOMMODATION(
            "accommodation",
            Set.of("hotel", "motel", "hostel", "guest_house", "bed_and_breakfast")),
    TRANSPORTATION(
            "transportation",
            Set.of(
                    "airport",
                    "train_station",
                    "bus_station",
                    "subway_station",
                    "transit_station",
                    "ferry_terminal",
                    "taxi_stand",
                    "car_rental",
                    "parking",
                    "gas_station")),
    FOOD(
            "food",
            Set.of(
                    "restaurant",
                    "cafe",
                    "bar",
                    "bakery",
                    "meal_takeaway",
                    "meal_delivery",
                    "food",
                    "seafood_restaurant",
                    "steak_house",
                    "italian_restaurant",
                    "chinese_restaurant",
                    "japanese_restaurant",
                    "mexican_restaurant",
                    "indian_restaurant",
                    "thai_restaurant",
                    "pizza_restaurant",
                    "burger_restaurant",
                    "sushi_restaurant",
                    "vegetarian_restaurant",
                    "vegan_restaurant",
                    "fast_food_restaurant",
                    "ice_cream_shop",
                    "coffee_shop",
                    "tea_house",
                    "brewery",
                    "winery",
                    "distillery")),
    LEISURE(
            "leisure",
            Set.of(
                    "tourist_attraction",
                    "museum",
                    "art_gallery",
                    "amusement_park",
                    "aquarium",
                    "zoo",
                    "park",
                    "national_park",
                    "historic_site",
                    "monument",
                    "statue",
                    "castle",
                    "palace",
                    "church",
                    "temple",
                    "mosque",
                    "synagogue",
                    "library",
                    "theater",
                    "cinema",
                    "stadium",
                    "arena",
                    "bowling_alley",
                    "casino",
                    "race_track",
                    "golf_course",
                    "ski_resort",
                    "water_park",
                    "hiking_trail",
                    "beach",
                    "mountain",
                    "lake",
                    "river",
                    "waterfall",
                    "forest",
                    "cave",
                    "volcano",
                    "island")),
    OTHER(
            "other",
            Set.of(
                    "locality",
                    "neighborhood",
                    "street_address",
                    "postal_code",
                    "country",
                    "point_of_interest",
                    "establishment",
                    "landmark",
                    "shopping_mall",
                    "grocery_store",
                    "pharmacy",
                    "bank",
                    "atm",
                    "post_office",
                    "hospital",
                    "police_station",
                    "fire_station"));

    private final String wireValue;
    private final Set<String> allowedSubTypes;

    ActivityType(String wireValue, Set<String> allowedSubTypes) {
        this.wireValue = wireValue;
        this.allowedSubTypes = allowedSubTypes;
    }

    public String wireValue() {
        return wireValue;
    }

    public Set<String> allowedSubTypes() {
        return allowedSubTypes;
    }

    public boolean allowsSubType(String subType) {
        return subType == null || allowedSubTypes.contains(subType);
    }

    public static ActivityType fromWire(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidActivityException("type is required");
        }
        String normalized = raw.strip().toLowerCase(Locale.ROOT);
        return Arrays.stream(values())
                .filter(value -> value.wireValue.equals(normalized))
                .findFirst()
                .orElseThrow(() -> new InvalidActivityException("type must be one of accommodation, transportation, food, leisure, other"));
    }
}
