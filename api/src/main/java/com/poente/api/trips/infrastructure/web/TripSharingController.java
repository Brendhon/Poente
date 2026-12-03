package com.poente.api.trips.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.shared.web.ApiErrorResponse;
import com.poente.api.trips.application.TripSharingUseCase;
import com.poente.api.trips.application.TripSharingUseCase.SharingChangedException;
import com.poente.api.trips.domain.port.TripShareRepository.Link;
import com.poente.api.trips.domain.port.TripShareRepository.TravelerVisibility;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Trips")
public class TripSharingController {
    private static final String TOKEN_HEADER = "X-Trip-Share-Token";
    private final TripSharingUseCase sharing;

    public TripSharingController(TripSharingUseCase sharing) {
        this.sharing = sharing;
    }

    @GetMapping("/trips/{tripId}/sharing")
    @Operation(summary = "Read a trip's sharing settings")
    public ResponseEntity<Status> status(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return uncached(sharing.status(principal, tripId).map(Status::active).orElse(new Status(false, null, false, TravelerVisibility.none)));
    }

    @GetMapping("/trips/{tripId}/sharing/preview")
    @Operation(summary = "Preview the public view of an owned trip")
    public ResponseEntity<SharedItineraryResponse> preview(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @RequestParam(defaultValue = "false") boolean includeCosts,
            @RequestParam(defaultValue = "none") TravelerVisibility travelerVisibility) {
        return uncached(SharedItineraryResponse.from(sharing.preview(principal, tripId, includeCosts, travelerVisibility)));
    }

    @PutMapping("/trips/{tripId}/sharing")
    @Operation(summary = "Enable sharing or update visibility without changing the active link")
    @ApiResponse(responseCode = "409", description = "Sharing settings changed since the caller opened them")
    public ResponseEntity<Status> enable(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @RequestHeader(value = TOKEN_HEADER, required = false) String expectedToken,
            @Valid @RequestBody Settings settings) {
        var expected = settings.expectedSettings();
        var expectedLink = expected == null ? null : new Link(expectedToken, expected.includeCosts(), expected.travelerVisibility());
        return uncached(Status.active(sharing.enable(principal, tripId, settings.includeCosts(),
                settings.travelerVisibility(), expectedToken, expectedLink)));
    }

    @DeleteMapping("/trips/{tripId}/sharing")
    @Operation(summary = "Revoke the active link to an owned trip")
    @ApiResponse(responseCode = "204", description = "Sharing is inactive")
    @ApiResponse(responseCode = "409", description = "The active link has changed")
    public ResponseEntity<Void> revoke(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @RequestHeader(value = TOKEN_HEADER, required = false) String expectedToken) {
        sharing.revoke(principal, tripId, expectedToken);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/shared-itinerary")
    @Operation(summary = "Read an itinerary by sharing token")
    @ApiResponse(responseCode = "404", description = "Sharing token is absent, invalid, or revoked")
    public ResponseEntity<SharedItineraryResponse> read(@RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return uncached(SharedItineraryResponse.from(sharing.read(token).orElseThrow(SharedItineraryNotFound::new)));
    }

    @ExceptionHandler(SharedItineraryNotFound.class)
    public ResponseEntity<ApiErrorResponse> sharedItineraryNotFound() {
        return ResponseEntity.status(404).cacheControl(CacheControl.noStore())
                .body(new ApiErrorResponse("Not Found", "SHARED_ITINERARY_NOT_FOUND", "Shared itinerary not found"));
    }

    @ExceptionHandler(SharingChangedException.class)
    public ResponseEntity<ApiErrorResponse> sharingChanged() {
        return ResponseEntity.status(409).cacheControl(CacheControl.noStore())
                .body(new ApiErrorResponse("Conflict", "TRIP_SHARING_CHANGED", "The active link has changed"));
    }

    private static <T> ResponseEntity<T> uncached(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    public record Settings(@NotNull Boolean includeCosts, TravelerVisibility travelerVisibility,
            @Valid ExpectedSettings expectedSettings) {}

    public record ExpectedSettings(@NotNull Boolean includeCosts, @NotNull TravelerVisibility travelerVisibility) {}

    private static final class SharedItineraryNotFound extends RuntimeException {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Status(boolean active, String token, boolean includeCosts, TravelerVisibility travelerVisibility) {
        static Status active(Link link) {
            return new Status(true, link.token(), link.includeCosts(), link.travelerVisibility());
        }
    }
}
