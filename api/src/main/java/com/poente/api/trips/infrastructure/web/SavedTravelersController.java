package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.SavedTravelersUseCase;
import com.poente.api.trips.application.SavedTravelersUseCase.Candidate;
import com.poente.api.trips.domain.TripProfile;
import com.poente.api.trips.domain.TripTraveler.Details;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Saved;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/profile/saved-travelers")
@Tag(name = "Travelers", description = "Saved traveler profiles and trip rosters")
public class SavedTravelersController {
    public record Request(
            @NotBlank @Size(max = Details.NAME_MAX_LENGTH) String name,
            @Size(max = 16) String ageGroup,
            @Size(max = Details.NOTES_MAX_LENGTH) String notes,
            @Size(max = 16) String preferredPace,
            @Size(max = 24) String mobilityAccessibility,
            @Size(max = TripProfile.MAX_INTERESTS) List<@Size(max = TripProfile.MAX_INTEREST_LENGTH) String> travelInterests) {
        public Details toDetails() {
            return new Details(name, ageGroup, notes, preferredPace, mobilityAccessibility, travelInterests);
        }
    }

    public record Response(List<Saved> items, long total, int page, int size, Candidate self) {}

    private final SavedTravelersUseCase travelers;

    public SavedTravelersController(SavedTravelersUseCase travelers) {
        this.travelers = travelers;
    }

    @GetMapping
    @Operation(summary = "List the account's saved travelers and the owner's reusable profile")
    public Response list(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        var result = travelers.list(principal, page, size);
        return new Response(result.items(), result.total(), result.page(), result.size(), travelers.self(principal));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a saved traveler of the authenticated account")
    public Saved get(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return travelers.get(principal, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a saved traveler in the authenticated account")
    public Saved create(@AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody Request request) {
        return travelers.create(principal, request.toDetails());
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a saved traveler of the authenticated account")
    public Saved update(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id,
            @Valid @RequestBody Request request) {
        return travelers.update(principal, id, request.toDetails());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove a saved traveler while preserving trip copies")
    public void remove(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        travelers.remove(principal, id);
    }
}
