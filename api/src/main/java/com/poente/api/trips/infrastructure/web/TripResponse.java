package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.Trip;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Schema(description = "Trip owned by the authenticated user")
public record TripResponse(
        @Schema(example = "550e8400-e29b-41d4-a716-446655440000", description = "Trip identifier") UUID id,
        @Schema(example = "Férias em Portugal") String name,
        @Schema(example = "Roteiro de dez dias entre Lisboa e Porto", nullable = true) String description,
        TripCountryResponse country,
        @Schema(example = "[\"Lisboa\", \"Porto\"]", description = "Cities or regions; empty when none")
                List<String> destinations,
        @Schema(example = "2027-03-10") LocalDate startDate,
        @Schema(example = "2027-03-20") LocalDate endDate,
        @Schema(
                        example = "future",
                        allowableValues = {"past", "active", "future"},
                        description = "Status derived from the date range and the reference date")
                String status,
        TripProfileResponse profile,
        Instant createdAt,
        Instant updatedAt,
        @Schema(example = "BRL") String defaultCurrency,
        @Schema(example = "2") int currencyFractionDigits) {

    static TripResponse from(Trip trip, LocalDate today, int namedTravelerCount) {
        return new TripResponse(
                trip.id(),
                trip.name(),
                trip.description(),
                TripCountryResponse.from(trip.country()),
                trip.destinations(),
                trip.startDate(),
                trip.endDate(),
                trip.status(today).name().toLowerCase(Locale.ROOT),
                TripProfileResponse.from(trip.profile(), namedTravelerCount),
                trip.createdAt(),
                trip.updatedAt(),
                trip.defaultCurrency(),
                trip.currencyFractionDigits());
    }
}
