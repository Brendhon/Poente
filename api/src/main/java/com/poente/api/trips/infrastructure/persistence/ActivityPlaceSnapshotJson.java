package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.ActivityPlace;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** JSONB wire representation of an {@link ActivityPlace} snapshot persisted on {@code trip_activities}. */
public record ActivityPlaceSnapshotJson(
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
        PriceRangeJson priceRange,
        String websiteUri,
        String internationalPhoneNumber,
        String googleMapsUri,
        LocalDate openingHoursAsOf) {

    public record PriceRangeJson(MoneyJson startPrice, MoneyJson endPrice) {
        static PriceRangeJson fromDomain(ActivityPlace.PriceRange range) {
            if (range == null) {
                return null;
            }
            return new PriceRangeJson(
                    MoneyJson.fromDomain(range.startPrice()), MoneyJson.fromDomain(range.endPrice()));
        }

        ActivityPlace.PriceRange toDomain() {
            if (startPrice == null && endPrice == null) {
                return null;
            }
            return new ActivityPlace.PriceRange(
                    startPrice == null ? null : startPrice.toDomain(),
                    endPrice == null ? null : endPrice.toDomain());
        }
    }

    public record MoneyJson(String currencyCode, BigDecimal amount) {
        static MoneyJson fromDomain(ActivityPlace.Money money) {
            if (money == null) {
                return null;
            }
            return new MoneyJson(money.currencyCode(), money.amount());
        }

        ActivityPlace.Money toDomain() {
            return new ActivityPlace.Money(currencyCode, amount);
        }
    }

    static ActivityPlaceSnapshotJson fromDomain(ActivityPlace place) {
        if (place == null) {
            return null;
        }
        return new ActivityPlaceSnapshotJson(
                place.placeId(),
                place.displayName(),
                place.formattedAddress(),
                place.latitude(),
                place.longitude(),
                place.primaryType(),
                place.types(),
                place.rating(),
                place.userRatingCount(),
                place.weekdayDescriptions(),
                place.priceLevel(),
                PriceRangeJson.fromDomain(place.priceRange()),
                place.websiteUri(),
                place.internationalPhoneNumber(),
                place.googleMapsUri(),
                place.openingHoursAsOf());
    }

    ActivityPlace toDomain() {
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
                priceRange == null ? null : priceRange.toDomain(),
                websiteUri,
                internationalPhoneNumber,
                googleMapsUri,
                openingHoursAsOf);
    }
}
