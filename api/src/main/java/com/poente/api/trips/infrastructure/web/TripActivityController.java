package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.CreateActivityUseCase;
import com.poente.api.trips.application.DeleteActivityUseCase;
import com.poente.api.trips.application.GetActivityUseCase;
import com.poente.api.trips.application.GetTripItineraryUseCase;
import com.poente.api.trips.application.UpdateActivityUseCase;
import com.poente.api.trips.domain.Activity;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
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

    public TripActivityController(
            CreateActivityUseCase createActivityUseCase,
            GetActivityUseCase getActivityUseCase,
            UpdateActivityUseCase updateActivityUseCase,
            DeleteActivityUseCase deleteActivityUseCase,
            GetTripItineraryUseCase getTripItineraryUseCase) {
        this.createActivityUseCase = createActivityUseCase;
        this.getActivityUseCase = getActivityUseCase;
        this.updateActivityUseCase = updateActivityUseCase;
        this.deleteActivityUseCase = deleteActivityUseCase;
        this.getTripItineraryUseCase = getTripItineraryUseCase;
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

    @DeleteMapping("/activities/{activityId}")
    @Operation(summary = "Delete an activity from a trip")
    public ResponseEntity<Void> deleteActivity(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID activityId) {
        deleteActivityUseCase.execute(principal, tripId, activityId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/itinerary")
    @Operation(summary = "Fetch the day-grouped itinerary for a trip")
    public TripItineraryResponse getItinerary(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return TripItineraryResponse.from(getTripItineraryUseCase.execute(principal, tripId));
    }
}
