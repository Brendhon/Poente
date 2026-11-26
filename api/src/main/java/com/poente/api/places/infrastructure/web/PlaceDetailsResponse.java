package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceMoney;
import com.poente.api.places.domain.PlacePriceRange;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.util.List;

@Schema(description = "Normalized Google Place details snapshot")
public record PlaceDetailsResponse(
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
        @Schema(
                        example = "[\"segunda-feira: 10:00 – 20:00\"]",
                        description = "Weekly opening hours descriptions")
                List<String> weekdayDescriptions,
        @Schema(example = "PRICE_LEVEL_MODERATE", nullable = true) String priceLevel,
        @Schema(nullable = true) PlacePriceRangeResponse priceRange,
        @Schema(example = "https://www.museodelprado.es", nullable = true) String websiteUri,
        @Schema(example = "+34 913 30 28 00", nullable = true) String internationalPhoneNumber,
        @Schema(example = "https://maps.google.com/?cid=12345", nullable = true)
                String googleMapsUri) {

    @Schema(description = "Estimated price range bounds")
    public record PlacePriceRangeResponse(
            @Schema(nullable = true) PlaceMoneyResponse startPrice,
            @Schema(nullable = true) PlaceMoneyResponse endPrice) {

        static PlacePriceRangeResponse from(PlacePriceRange range) {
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

        static PlaceMoneyResponse from(PlaceMoney money) {
            if (money == null) {
                return null;
            }
            return new PlaceMoneyResponse(money.currencyCode(), money.amount());
        }
    }

    static PlaceDetailsResponse from(Place place) {
        return new PlaceDetailsResponse(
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
                place.googleMapsUri());
    }
}
