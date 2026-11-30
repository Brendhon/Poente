package com.poente.api.trips.domain;

import java.math.BigDecimal;
import java.net.URI;
import java.time.LocalDate;
import java.util.List;

/** Immutable place snapshot stored alongside a trip activity, decoupled from the places context. */
public record ActivityPlace(
        String placeId,
        String displayName,
        String formattedAddress,
        Double latitude,
        Double longitude,
        String primaryType,
        List<String> types,
        Double rating,
        Integer userRatingCount,
        List<String> weekdayDescriptions,
        String priceLevel,
        PriceRange priceRange,
        String websiteUri,
        String internationalPhoneNumber,
        String googleMapsUri,
        LocalDate openingHoursAsOf) {

    public static final int PLACE_ID_MAX_LENGTH = 255;
    public static final int DISPLAY_NAME_MAX_LENGTH = 300;
    public static final int FORMATTED_ADDRESS_MAX_LENGTH = 500;
    public static final int TYPE_MAX_LENGTH = 64;
    public static final int TYPES_MAX_COUNT = 50;
    public static final int WEEKDAY_DESCRIPTIONS_MAX_COUNT = 14;
    public static final int WEEKDAY_DESCRIPTION_MAX_LENGTH = 200;
    public static final int URI_MAX_LENGTH = 2048;
    public static final int CURRENCY_CODE_MAX_LENGTH = 16;

    public ActivityPlace {
        placeId = requireText(placeId, "place.placeId", PLACE_ID_MAX_LENGTH);
        displayName = requireText(displayName, "place.displayName", DISPLAY_NAME_MAX_LENGTH);
        formattedAddress = normalizeOptionalText(formattedAddress, "place.formattedAddress", FORMATTED_ADDRESS_MAX_LENGTH);

        if ((latitude == null) != (longitude == null)) {
            throw new InvalidActivityException("place.latitude and place.longitude must both be provided or both omitted");
        }
        if (latitude != null) {
            if (!Double.isFinite(latitude) || latitude < -90.0 || latitude > 90.0) {
                throw new InvalidActivityException("place.latitude must be between -90 and 90");
            }
            if (!Double.isFinite(longitude) || longitude < -180.0 || longitude > 180.0) {
                throw new InvalidActivityException("place.longitude must be between -180 and 180");
            }
        }

        primaryType = normalizeOptionalText(primaryType, "place.primaryType", TYPE_MAX_LENGTH);
        types = normalizeList(types, "place.types", TYPES_MAX_COUNT, TYPE_MAX_LENGTH);

        if (rating != null && (!Double.isFinite(rating) || rating < 0.0 || rating > 5.0)) {
            throw new InvalidActivityException("place.rating must be between 0 and 5");
        }
        if (userRatingCount != null && userRatingCount < 0) {
            throw new InvalidActivityException("place.userRatingCount must be zero or positive");
        }

        weekdayDescriptions = normalizeList(
                weekdayDescriptions,
                "place.weekdayDescriptions",
                WEEKDAY_DESCRIPTIONS_MAX_COUNT,
                WEEKDAY_DESCRIPTION_MAX_LENGTH);
        priceLevel = normalizeOptionalText(priceLevel, "place.priceLevel", TYPE_MAX_LENGTH);
        websiteUri = normalizeHttpUri(websiteUri, "place.websiteUri");
        internationalPhoneNumber =
                normalizeOptionalText(internationalPhoneNumber, "place.internationalPhoneNumber", TYPE_MAX_LENGTH);
        googleMapsUri = normalizeHttpUri(googleMapsUri, "place.googleMapsUri");
        // The date only qualifies opening hours; without hours it carries no meaning.
        if (weekdayDescriptions.isEmpty()) {
            openingHoursAsOf = null;
        }
    }

    /** Returns this snapshot with opening hours dated {@code asOf} unless they already carry a date. */
    public ActivityPlace withOpeningHoursAsOf(LocalDate asOf) {
        if (openingHoursAsOf != null) {
            return this;
        }
        return new ActivityPlace(
                placeId,
                displayName,
                formattedAddress,
                latitude,
                longitude,
                primaryType,
                types,
                rating,
                userRatingCount,
                weekdayDescriptions,
                priceLevel,
                priceRange,
                websiteUri,
                internationalPhoneNumber,
                googleMapsUri,
                asOf);
    }

    public record PriceRange(Money startPrice, Money endPrice) {}

    public record Money(String currencyCode, BigDecimal amount) {
        public Money {
            currencyCode = requireText(currencyCode, "place.priceRange.currencyCode", CURRENCY_CODE_MAX_LENGTH);
            if (amount == null) {
                throw new InvalidActivityException("place.priceRange.amount is required");
            }
        }
    }

    private static String requireText(String raw, String field, int maxLength) {
        String normalized = normalizeOptionalText(raw, field, maxLength);
        if (normalized == null) {
            throw new InvalidActivityException(field + " is required");
        }
        return normalized;
    }

    private static String normalizeOptionalText(String raw, String field, int maxLength) {
        if (raw == null) {
            return null;
        }
        String stripped = raw.strip();
        if (stripped.isEmpty()) {
            return null;
        }
        if (stripped.length() > maxLength) {
            throw new InvalidActivityException(field + " must not exceed " + maxLength + " characters");
        }
        return stripped;
    }

    private static String normalizeHttpUri(String raw, String field) {
        String normalized = normalizeOptionalText(raw, field, URI_MAX_LENGTH);
        if (normalized == null) {
            return null;
        }
        try {
            String scheme = URI.create(normalized).getScheme();
            if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
                throw new InvalidActivityException(field + " must use http or https scheme");
            }
        } catch (IllegalArgumentException ex) {
            throw new InvalidActivityException(field + " must be a valid URI");
        }
        return normalized;
    }

    private static List<String> normalizeList(List<String> raw, String field, int maxCount, int maxItemLength) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        if (raw.size() > maxCount) {
            throw new InvalidActivityException(field + " must contain at most " + maxCount + " items");
        }
        return raw.stream()
                .map(item -> {
                    if (item == null) {
                        throw new InvalidActivityException(field + " entries must not be blank");
                    }
                    String stripped = item.strip();
                    if (stripped.isEmpty() || stripped.length() > maxItemLength) {
                        throw new InvalidActivityException(
                                field + " entries must be between 1 and " + maxItemLength + " characters");
                    }
                    return stripped;
                })
                .toList();
    }
}
