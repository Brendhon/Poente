package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.application.MoveActivitiesUseCase.Selection;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ActivityMoveRequests {
    private ActivityMoveRequests() {}

    public record PreviewRequest(
            @NotNull LocalDate sourceDate,
            @NotNull LocalDate destinationDate,
            @NotEmpty List<@NotNull UUID> activityIds) {

        Selection selection() {
            return new Selection(sourceDate, destinationDate, activityIds);
        }
    }

    public record ConfirmRequest(
            @NotNull LocalDate sourceDate,
            @NotNull LocalDate destinationDate,
            @NotEmpty List<@NotNull UUID> activityIds,
            @NotNull @Pattern(regexp = "[0-9a-f]{64}")
            @Schema(description = "Token from the preview of this selection") String previewToken,
            @NotNull @Schema(description = "Whether the user accepted the displayed overlaps") Boolean acceptOverlaps) {

        Selection selection() {
            return new Selection(sourceDate, destinationDate, activityIds);
        }
    }

    public record PreviewResponse(
            String previewToken,
            @Schema(description = "Destination agenda with the selected activities provisionally added")
            TripItineraryResponse.ItineraryDayResponse destinationDay) {}
}
