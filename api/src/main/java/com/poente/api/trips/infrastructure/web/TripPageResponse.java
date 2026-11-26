package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.TripPage;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;

@Schema(description = "Paginated trip listing")
public record TripPageResponse(
        List<TripResponse> items,
        @Schema(example = "42", description = "Total trips matching the filter") long total,
        @Schema(example = "0", description = "Zero-based page index actually applied") int page,
        @Schema(example = "20", description = "Page size actually applied") int size) {

    static TripPageResponse from(TripPage page, LocalDate today) {
        return new TripPageResponse(
                page.items().stream().map(trip -> TripResponse.from(trip, today)).toList(),
                page.total(),
                page.page(),
                page.size());
    }
}
