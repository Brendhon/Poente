package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.TripTravelersUseCase;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.TripTraveler;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/trips/{tripId}/travelers")
public class TripTravelersController {

    public record Request(
            @NotBlank @Size(max = TripTraveler.Details.NAME_MAX_LENGTH) String name,
            @Schema(allowableValues = {"child", "teen", "adult", "older_adult"}, nullable = true) String ageGroup,
            @Size(max = TripTraveler.Details.NOTES_MAX_LENGTH) String notes,
            @Schema(description = "Identify one of the unnamed travelers when adding to an existing trip")
            Boolean alreadyCounted) {
        TripTraveler.Details toDetails() {
            return new TripTraveler.Details(name, ageGroup, notes);
        }
    }

    public record Response(UUID id, String name, String ageGroup, String notes) {
        static Response from(TripTraveler traveler) {
            var details = traveler.details();
            return new Response(traveler.id(), details.name(), details.ageGroup(), details.notes());
        }
    }

    public record RosterResponse(List<Response> items, Integer manualTravelerCount) {}

    private final TripTravelersUseCase travelers;

    public TripTravelersController(TripTravelersUseCase travelers) {
        this.travelers = travelers;
    }

    @GetMapping
    @Operation(summary = "List the travelers of an owned trip")
    public RosterResponse list(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        var roster = travelers.getRoster(principal, tripId);
        return new RosterResponse(roster.travelers().stream().map(Response::from).toList(),
                roster.trip().profile().travelerCount());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a traveler to an owned trip")
    public Response add(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId, @Valid @RequestBody Request request) {
        return Response.from(travelers.add(principal, tripId, request.toDetails(), Boolean.TRUE.equals(request.alreadyCounted())));
    }

    @PutMapping("/{travelerId}")
    @Operation(summary = "Update a traveler of an owned trip")
    public Response update(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @PathVariable UUID travelerId, @Valid @RequestBody Request request) {
        if (Boolean.TRUE.equals(request.alreadyCounted())) throw new InvalidTripException("Already-counted only applies to additions");
        return Response.from(travelers.update(principal, tripId, travelerId, request.toDetails()));
    }

    @DeleteMapping("/{travelerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove a traveler from an owned trip")
    public void remove(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId, @PathVariable UUID travelerId) {
        travelers.remove(principal, tripId, travelerId);
    }
}
