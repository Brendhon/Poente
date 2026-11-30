package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.ActivityPlace;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "Place details snapshot stored on an activity")
public record ActivityPlaceResponse(
        @Schema(example = "ChIJgZT1kQG1j4AR81kSkH72WQA") String placeId,
        @Schema(example = "Museu Nacional do Prado") String displayName,
        @Schema(example = "C. de Ruiz de Alarcón, 23, Retiro, 28014 Madrid, Espanha", nullable = true)
                String formattedAddress,
        @Schema(example = "40.4137818", nullable = true) Double latitude,
        @Schema(example = "-3.6921271", nullable = true) Double longitude,
        @Schema(example = "museum", nullable = true) String primaryType,
        @Schema(example = "[\"museum\", \"tourist_attraction\"]") List<String> types,
        @Schema(example = "4.8", nullable = true) Double rating,
        @Schema(example = "112400", nullable = true) Integer userRatingCount,
        @Schema(example = "[\"segunda-feira: 10:00 – 20:00\"]") List<String> weekdayDescriptions,
        @Schema(example = "PRICE_LEVEL_MODERATE", nullable = true) String priceLevel,
        @Schema(nullable = true) PlacePriceRangeResponse priceRange,
        @Schema(example = "https://www.museodelprado.es", nullable = true) String websiteUri,
        @Schema(example = "+34 913 30 28 00", nullable = true) String internationalPhoneNumber,
        @Schema(example = "https://maps.google.com/?cid=12345", nullable = true)
                String googleMapsUri,
        @Schema(
                        description = "Date the opening hours were looked up; present when they came from an earlier"
                                + " trip and may be outdated",
                        example = "2026-05-14",
                        nullable = true)
                LocalDate openingHoursAsOf) {

    @Schema(description = "Estimated price range bounds")
    public record PlacePriceRangeResponse(
            @Schema(nullable = true) PlaceMoneyResponse startPrice,
            @Schema(nullable = true) PlaceMoneyResponse endPrice) {

        static PlacePriceRangeResponse from(ActivityPlace.PriceRange range) {
            if (range == null) {
                return null;
            }
            return new PlacePriceRangeResponse(
                    PlaceMoneyResponse.from(range.startPrice()),
                    PlaceMoneyResponse.from(range.endPrice()));
        }
    }

    @Schema(description = "Monetary amount with ISO currency code")
    public record PlaceMoneyResponse(
            @Schema(example = "EUR") String currencyCode,
            @Schema(example = "15") BigDecimal amount) {

        static PlaceMoneyResponse from(ActivityPlace.Money money) {
            if (money == null) {
                return null;
            }
            return new PlaceMoneyResponse(money.currencyCode(), money.amount());
        }
    }

    static ActivityPlaceResponse from(ActivityPlace place) {
        if (place == null) {
            return null;
        }
        return new ActivityPlaceResponse(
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
                PlacePriceRangeResponse.from(place.priceRange()),
                place.websiteUri(),
                place.internationalPhoneNumber(),
                place.googleMapsUri(),
                place.openingHoursAsOf());
    }
}
