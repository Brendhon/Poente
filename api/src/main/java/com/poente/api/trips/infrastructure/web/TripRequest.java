package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.application.SavedTravelersUseCase.Selection;
import com.poente.api.trips.application.TripDetails;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.TripCountry;
import com.poente.api.trips.domain.TripProfile;
import com.poente.api.trips.infrastructure.web.TripTravelersController.Request;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "Trip fields for creation or full replacement")
public record TripRequest(
        @Schema(example = "Férias em Portugal", description = "Trip name (3-100 characters after trimming)")
                @NotBlank(message = "name is required")
                @Size(min = 3, max = 100, message = "name must be between 3 and 100 characters")
                String name,
        @Schema(
                        example = "Roteiro de dez dias entre Lisboa e Porto",
                        description = "Optional description (10-1000 characters when provided; blank means none)",
                        nullable = true)
                @Size(max = 1000, message = "description must not exceed 1000 characters")
                String description,
        @NotNull(message = "country is required") @Valid TripCountryRequest country,
        @Schema(
                        example = "[\"Lisboa\", \"Porto\"]",
                        description = "Optional cities or regions (at most 20, each 1-100 characters); omitted means none",
                        nullable = true)
                @Size(max = 20, message = "destinations must contain at most 20 items")
                List<
                                @NotBlank(message = "each destination must not be blank")
                                @Size(max = 100, message = "each destination must not exceed 100 characters")
                                String>
                        destinations,
        @Schema(example = "2027-03-10", description = "First day of the trip (ISO local date)")
                @NotNull(message = "startDate is required")
                LocalDate startDate,
        @Schema(example = "2027-03-20", description = "Last day of the trip (ISO local date, on or after startDate)")
                @NotNull(message = "endDate is required")
                LocalDate endDate,
        @Schema(description = "Optional trip planning profile; omitted or null means empty profile", nullable = true)
                @Valid
                TripProfileRequest profile,
        @Schema(description = "Optional named roster for trip creation")
        @Size(max = TripProfile.TRAVELER_COUNT_MAX)
        List<@NotNull @Valid Request> travelers,
        @Schema(example = "BRL", description = "ISO budget currency. Omit on update to preserve the current currency.")
        String defaultCurrency,
        @Schema(
                description = "When true and startDate changes on update, shift all trip activities by the same number of days atomically",
                nullable = true)
        Boolean shiftActivities) {

    List<Selection> toTravelerSelections() {
        if (travelers == null) return List.of();
        if (travelers.stream().anyMatch(request -> Boolean.TRUE.equals(request.alreadyCounted()))) {
            throw new InvalidTripException("Send the remaining unnamed count when creating a trip");
        }
        return travelers.stream().map(request -> request.toSelection(true)).toList();
    }

    TripDetails toDetails() {
        return new TripDetails(
                name,
                description,
                country == null ? null : new TripCountry(country.code(), country.name()),
                destinations,
                startDate,
                endDate,
                profile == null ? TripProfile.empty() : profile.toDomain(),
                defaultCurrency);
    }
}
