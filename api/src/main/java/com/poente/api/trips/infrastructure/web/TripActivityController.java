package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.CreateActivityUseCase;
import com.poente.api.trips.application.DeleteActivityUseCase;
import com.poente.api.trips.application.EnrichActivityPlaceUseCase;
import com.poente.api.trips.application.GetActivityUseCase;
import com.poente.api.trips.application.GetTripItineraryUseCase;
import com.poente.api.trips.application.ListPreviousPlacesUseCase;
import com.poente.api.trips.application.MoveActivitiesUseCase;
import com.poente.api.trips.application.UpdateActivityUseCase;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/trips/{tripId}")
@Tag(name = "Trips", description = "Trips owned by the authenticated user")
public class TripActivityController {

    private final CreateActivityUseCase createActivityUseCase;
    private final GetActivityUseCase getActivityUseCase;
    private final UpdateActivityUseCase updateActivityUseCase;
    private final DeleteActivityUseCase deleteActivityUseCase;
    private final GetTripItineraryUseCase getTripItineraryUseCase;
    private final MoveActivitiesUseCase moveActivitiesUseCase;
    private final ListPreviousPlacesUseCase listPreviousPlacesUseCase;
    private final EnrichActivityPlaceUseCase enrichActivityPlaceUseCase;

    public TripActivityController(
            CreateActivityUseCase createActivityUseCase,
            GetActivityUseCase getActivityUseCase,
            UpdateActivityUseCase updateActivityUseCase,
            DeleteActivityUseCase deleteActivityUseCase,
            GetTripItineraryUseCase getTripItineraryUseCase,
            MoveActivitiesUseCase moveActivitiesUseCase,
            ListPreviousPlacesUseCase listPreviousPlacesUseCase,
            EnrichActivityPlaceUseCase enrichActivityPlaceUseCase) {
        this.createActivityUseCase = createActivityUseCase;
        this.getActivityUseCase = getActivityUseCase;
        this.updateActivityUseCase = updateActivityUseCase;
        this.deleteActivityUseCase = deleteActivityUseCase;
        this.getTripItineraryUseCase = getTripItineraryUseCase;
        this.moveActivitiesUseCase = moveActivitiesUseCase;
        this.listPreviousPlacesUseCase = listPreviousPlacesUseCase;
        this.enrichActivityPlaceUseCase = enrichActivityPlaceUseCase;
    }

    @PostMapping("/activities")
    @Operation(summary = "Create an activity in a trip")
    public ResponseEntity<ActivityResponse> createActivity(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @Valid @RequestBody ActivityRequest request) {
        Activity activity = createActivityUseCase.execute(principal, tripId, request.toDetails());
        URI location = ServletUriComponentsBuilder.fromCurrentRequestUri()
                .path("/{activityId}")
                .buildAndExpand(activity.id())
                .toUri();
        return ResponseEntity.created(location).body(ActivityResponse.from(activity));
    }

    @GetMapping("/activities/{activityId}")
    @Operation(summary = "Fetch an activity in a trip")
    public ActivityResponse getActivity(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID activityId) {
        return ActivityResponse.from(getActivityUseCase.execute(principal, tripId, activityId));
    }

    @PutMapping("/activities/{activityId}")
    @Operation(summary = "Replace every editable field of an activity")
    public ActivityResponse updateActivity(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID activityId,
            @Valid @RequestBody ActivityRequest request) {
        return ActivityResponse.from(
                updateActivityUseCase.execute(principal, tripId, activityId, request.toDetails()));
    }

    public record StatusRequest(
            @NotBlank @io.swagger.v3.oas.annotations.media.Schema(
                    allowableValues = {"idea", "quoted", "chosen", "booked"}) String status) {}

    @PatchMapping("/activities/{activityId}/status")
    @Operation(summary = "Update the lifecycle status of an owned activity")
    public ActivityResponse updateStatus(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID activityId,
            @Valid @RequestBody StatusRequest request) {
        return ActivityResponse.from(updateActivityUseCase.updateStatus(
                principal, tripId, activityId, ActivityStatus.fromWire(request.status())));
    }

    @PostMapping("/activities/{activityId}/enrich-place")
    @Operation(summary = "Automatically enrich an eligible activity without a linked place using Google Places")
    public ActivityResponse enrichActivityPlace(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID activityId) {
        return ActivityResponse.from(
                enrichActivityPlaceUseCase.execute(principal, tripId, activityId));
    }

    @DeleteMapping("/activities/{activityId}")
    @Operation(summary = "Delete an activity from a trip")
    public ResponseEntity<Void> deleteActivity(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID activityId) {
        deleteActivityUseCase.execute(principal, tripId, activityId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/activities/move/preview")
    @Operation(summary = "Preview a move of activities to another day")
    public ActivityMoveRequests.PreviewResponse previewMove(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @Valid @RequestBody ActivityMoveRequests.PreviewRequest request) {
        var preview = moveActivitiesUseCase.preview(principal, tripId, request.selection());
        return new ActivityMoveRequests.PreviewResponse(
                preview.token(), TripItineraryResponse.ItineraryDayResponse.from(preview.destinationDay()));
    }

    @PostMapping("/activities/move")
    @Operation(summary = "Move the confirmed selection of activities atomically")
    public List<ActivityResponse> moveActivities(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @Valid @RequestBody ActivityMoveRequests.ConfirmRequest request) {
        return moveActivitiesUseCase
                .confirm(principal, tripId, request.selection(), request.previewToken(), request.acceptOverlaps())
                .stream()
                .map(ActivityResponse::from)
                .toList();
    }

    @GetMapping("/itinerary")
    @Operation(summary = "Fetch the day-grouped itinerary for a trip")
    public TripItineraryResponse getItinerary(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return TripItineraryResponse.from(getTripItineraryUseCase.execute(principal, tripId));
    }

    @GetMapping("/previous-places")
    @Operation(summary = "List places from the traveler's other trips to reuse in this trip")
    public PreviousPlacesResponse listPreviousPlaces(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return PreviousPlacesResponse.from(listPreviousPlacesUseCase.execute(principal, tripId));
    }
}
