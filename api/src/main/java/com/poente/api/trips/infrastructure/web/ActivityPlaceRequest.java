package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.ActivityPlace;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "Place details snapshot attached to a trip activity")
public record ActivityPlaceRequest(
        @Schema(example = "ChIJgZT1kQG1j4AR81kSkH72WQA")
                @NotBlank(message = "place.placeId is required")
                @Size(max = ActivityPlace.PLACE_ID_MAX_LENGTH, message = "place.placeId must not exceed 255 characters")
                String placeId,
        @Schema(example = "Museu Nacional do Prado")
                @NotBlank(message = "place.displayName is required")
                @Size(
                        max = ActivityPlace.DISPLAY_NAME_MAX_LENGTH,
                        message = "place.displayName must not exceed 300 characters")
                String displayName,
        @Schema(example = "C. de Ruiz de Alarcón, 23, Retiro, 28014 Madrid, Espanha", nullable = true)
                @Size(
                        max = ActivityPlace.FORMATTED_ADDRESS_MAX_LENGTH,
                        message = "place.formattedAddress must not exceed 500 characters")
                String formattedAddress,
        @Schema(example = "40.4137818", nullable = true)
                @DecimalMin(value = "-90.0", message = "place.latitude must be between -90 and 90")
                @DecimalMax(value = "90.0", message = "place.latitude must be between -90 and 90")
                Double latitude,
        @Schema(example = "-3.6921271", nullable = true)
                @DecimalMin(value = "-180.0", message = "place.longitude must be between -180 and 180")
                @DecimalMax(value = "180.0", message = "place.longitude must be between -180 and 180")
                Double longitude,
        @Schema(example = "museum", nullable = true)
                @Size(
                        max = ActivityPlace.TYPE_MAX_LENGTH,
                        message = "place.primaryType must not exceed 64 characters")
                String primaryType,
        @Schema(example = "[\"museum\", \"tourist_attraction\"]", nullable = true)
                @Size(
                        max = ActivityPlace.TYPES_MAX_COUNT,
                        message = "place.types must contain at most 50 items")
                List<
                                @NotBlank(message = "place.types entries must not be blank")
                                @Size(
                                        max = ActivityPlace.TYPE_MAX_LENGTH,
                                        message = "place.types entries must not exceed 64 characters")
                                String>
                        types,
        @Schema(example = "4.8", nullable = true)
                @DecimalMin(value = "0.0", message = "place.rating must be between 0 and 5")
                @DecimalMax(value = "5.0", message = "place.rating must be between 0 and 5")
                Double rating,
        @Schema(example = "112400", nullable = true)
                @Min(value = 0, message = "place.userRatingCount must be zero or positive")
                Integer userRatingCount,
        @Schema(example = "[\"segunda-feira: 10:00 – 20:00\"]", nullable = true)
                @Size(
                        max = ActivityPlace.WEEKDAY_DESCRIPTIONS_MAX_COUNT,
                        message = "place.weekdayDescriptions must contain at most 14 items")
                List<
                                @NotBlank(message = "place.weekdayDescriptions entries must not be blank")
                                @Size(
                                        max = ActivityPlace.WEEKDAY_DESCRIPTION_MAX_LENGTH,
                                        message = "place.weekdayDescriptions entries must not exceed 200 characters")
                                String>
                        weekdayDescriptions,
        @Schema(example = "PRICE_LEVEL_MODERATE", nullable = true)
                @Size(
                        max = ActivityPlace.TYPE_MAX_LENGTH,
                        message = "place.priceLevel must not exceed 64 characters")
                String priceLevel,
        @Schema(nullable = true) @Valid PlacePriceRangeRequest priceRange,
        @Schema(example = "https://www.museodelprado.es", nullable = true)
                @Size(max = ActivityPlace.URI_MAX_LENGTH, message = "place.websiteUri must not exceed 2048 characters")
                String websiteUri,
        @Schema(example = "+34 913 30 28 00", nullable = true)
                @Size(
                        max = ActivityPlace.TYPE_MAX_LENGTH,
                        message = "place.internationalPhoneNumber must not exceed 64 characters")
                String internationalPhoneNumber,
        @Schema(example = "https://maps.google.com/?cid=12345", nullable = true)
                @Size(
                        max = ActivityPlace.URI_MAX_LENGTH,
                        message = "place.googleMapsUri must not exceed 2048 characters")
                String googleMapsUri,
        @Schema(
                        description = "Date the opening hours were looked up; set only when they came from an earlier"
                                + " trip and may be outdated",
                        example = "2026-05-14",
                        nullable = true)
                LocalDate openingHoursAsOf) {

    @Schema(description = "Estimated price range bounds")
    public record PlacePriceRangeRequest(
            @Schema(nullable = true) @Valid PlaceMoneyRequest startPrice,
            @Schema(nullable = true) @Valid PlaceMoneyRequest endPrice) {

        ActivityPlace.PriceRange toDomain() {
            if (startPrice == null && endPrice == null) {
                return null;
            }
            return new ActivityPlace.PriceRange(
                    startPrice == null ? null : startPrice.toDomain(),
                    endPrice == null ? null : endPrice.toDomain());
        }
    }

    @Schema(description = "Monetary amount with ISO currency code")
    public record PlaceMoneyRequest(
            @Schema(example = "EUR")
                    @NotBlank(message = "place.priceRange.currencyCode is required")
                    @Size(
                            max = ActivityPlace.CURRENCY_CODE_MAX_LENGTH,
                            message = "place.priceRange.currencyCode must not exceed 16 characters")
                    String currencyCode,
            @Schema(example = "15") @NotNull(message = "place.priceRange.amount is required") BigDecimal amount) {

        ActivityPlace.Money toDomain() {
            return new ActivityPlace.Money(currencyCode, amount);
        }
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
