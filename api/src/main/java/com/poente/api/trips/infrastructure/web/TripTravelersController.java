package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.SavedTravelersUseCase;
import com.poente.api.trips.application.SavedTravelersUseCase.Candidate;
import com.poente.api.trips.application.SavedTravelersUseCase.Reviewed;
import com.poente.api.trips.application.SavedTravelersUseCase.Selection;
import com.poente.api.trips.application.TripTravelersUseCase;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.TripProfile;
import com.poente.api.trips.domain.TripTraveler;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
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
            @Size(max = TripTraveler.Details.NAME_MAX_LENGTH) String name,
            @Schema(allowableValues = {"child", "teen", "adult", "older_adult"}, nullable = true) String ageGroup,
            @Size(max = TripTraveler.Details.NOTES_MAX_LENGTH) String notes,
            @Schema(description = "Identify one of the unnamed travelers when adding to an existing trip")
            Boolean alreadyCounted,
            @Size(max = 16) String preferredPace,
            @Size(max = 24) String mobilityAccessibility,
            @Size(max = TripProfile.MAX_INTERESTS) List<@Size(max = TripProfile.MAX_INTEREST_LENGTH) String> travelInterests,
            Boolean saveForFuture,
            @Valid Reviewed reuse) {
        TripTraveler.Details toDetails() {
            return new TripTraveler.Details(name, ageGroup, notes, preferredPace, mobilityAccessibility, travelInterests);
        }

        Selection toSelection(boolean allowReuse) {
            if (reuse != null && (!allowReuse || name != null || ageGroup != null || notes != null
                    || preferredPace != null || mobilityAccessibility != null || travelInterests != null)) {
                throw new InvalidTripException("Reviewed travelers cannot be mixed with inline details");
            }
            return new Selection(reuse == null ? toDetails() : null, Boolean.TRUE.equals(saveForFuture), reuse);
        }
    }

    public record Preferences(
            @Size(max = 16) String preferredPace,
            @Size(max = 24) String mobilityAccessibility,
            @Size(max = TripProfile.MAX_INTERESTS) List<@Size(max = TripProfile.MAX_INTEREST_LENGTH) String> travelInterests) {}

    public record UpdateRequest(
            @NotBlank @Size(max = TripTraveler.Details.NAME_MAX_LENGTH) String name,
            @Size(max = 16) String ageGroup,
            @Size(max = TripTraveler.Details.NOTES_MAX_LENGTH) String notes,
            @Valid Preferences preferences,
            Boolean alreadyCounted) {}

    public record ReuseRequest(
            @NotEmpty @Size(max = TripProfile.TRAVELER_COUNT_MAX) List<@NotNull @Valid Reviewed> travelers,
            Boolean alreadyCounted) {}

    public record Response(UUID id, String name, String ageGroup, String notes,
            UUID personKey, String preferredPace, String mobilityAccessibility, List<String> travelInterests) {
        static Response from(TripTraveler traveler) {
            var details = traveler.details();
            return new Response(traveler.id(), details.name(), details.ageGroup(), details.notes(),
                    traveler.identity(), details.preferredPace(), details.mobilityAccessibility(), details.travelInterests());
        }
    }

    public record RosterResponse(List<Response> items, Integer manualTravelerCount) {}

    private final TripTravelersUseCase travelers;
    private final SavedTravelersUseCase saved;

    public TripTravelersController(TripTravelersUseCase travelers, SavedTravelersUseCase saved) {
        this.travelers = travelers;
        this.saved = saved;
    }

    @GetMapping
    @Operation(summary = "List the travelers of an owned trip")
    public RosterResponse list(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return response(travelers.getRoster(principal, tripId));
    }

    private static RosterResponse response(TripTravelersUseCase.Roster roster) {
        return new RosterResponse(roster.travelers().stream().map(Response::from).toList(),
                roster.trip().profile().travelerCount());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a traveler to an owned trip")
    public Response add(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId, @Valid @RequestBody Request request) {
        return Response.from(travelers.add(principal, tripId, request.toSelection(false), Boolean.TRUE.equals(request.alreadyCounted())));
    }

    @GetMapping("/reuse-preview")
    @Operation(summary = "Resolve current preferences for travelers of an owned, ended trip")
    public List<Candidate> reusePreview(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return saved.source(principal, tripId);
    }

    @PostMapping("/reuse")
    @Operation(summary = "Add reviewed people to an owned trip atomically")
    public RosterResponse reuse(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @Valid @RequestBody ReuseRequest request) {
        var selections = request.travelers().stream().map(person -> new Selection(null, false, person)).toList();
        return response(travelers.addSelections(principal, tripId, selections, Boolean.TRUE.equals(request.alreadyCounted())));
    }

    @PutMapping("/{travelerId}")
    @Operation(summary = "Update a traveler of an owned trip")
    public Response update(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @PathVariable UUID travelerId, @Valid @RequestBody UpdateRequest request) {
        if (Boolean.TRUE.equals(request.alreadyCounted())) {
            throw new InvalidTripException("Already-counted only applies to additions");
        }
        var preferences = request.preferences();
        var details = new TripTraveler.Details(request.name(), request.ageGroup(), request.notes(),
                preferences == null ? null : preferences.preferredPace(),
                preferences == null ? null : preferences.mobilityAccessibility(),
                preferences == null ? null : preferences.travelInterests());
        return Response.from(travelers.update(principal, tripId, travelerId, details, preferences == null));
    }

    @DeleteMapping("/{travelerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove a traveler from an owned trip")
    public void remove(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId, @PathVariable UUID travelerId) {
        travelers.remove(principal, tripId, travelerId);
    }
}
