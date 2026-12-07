package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.CreateTripUseCase;
import com.poente.api.trips.application.DeleteTripUseCase;
import com.poente.api.trips.application.GetTripUseCase;
import com.poente.api.trips.application.ListTripsUseCase;
import com.poente.api.trips.application.SavedTravelersUseCase;
import com.poente.api.trips.application.TripCalendar;
import com.poente.api.trips.application.TripTravelersUseCase;
import com.poente.api.trips.application.UpdateTripUseCase;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripFilter;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Page;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Source;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/trips")
@Tag(name = "Trips", description = "Trips owned by the authenticated user")
public class TripController {

    private static final String TODAY_DESCRIPTION =
            "Client local date used to derive trip status; defaults to the current date in the server time zone";

    private final CreateTripUseCase createTripUseCase;
    private final ListTripsUseCase listTripsUseCase;
    private final GetTripUseCase getTripUseCase;
    private final UpdateTripUseCase updateTripUseCase;
    private final DeleteTripUseCase deleteTripUseCase;
    private final TripCalendar tripCalendar;
    private final SavedTravelersUseCase savedTravelers;
    private final TripTravelersUseCase travelers;

    public TripController(
            CreateTripUseCase createTripUseCase,
            ListTripsUseCase listTripsUseCase,
            GetTripUseCase getTripUseCase,
            UpdateTripUseCase updateTripUseCase,
            DeleteTripUseCase deleteTripUseCase,
            TripCalendar tripCalendar, TripTravelersUseCase travelers, SavedTravelersUseCase savedTravelers) {
        this.createTripUseCase = createTripUseCase;
        this.listTripsUseCase = listTripsUseCase;
        this.getTripUseCase = getTripUseCase;
        this.updateTripUseCase = updateTripUseCase;
        this.deleteTripUseCase = deleteTripUseCase;
        this.tripCalendar = tripCalendar;
        this.travelers = travelers;
        this.savedTravelers = savedTravelers;
    }

    @PostMapping
    @Operation(summary = "Create a trip")
    public ResponseEntity<TripResponse> createTrip(
            @AuthenticationPrincipal AuthPrincipal principal, @Valid @RequestBody TripRequest request) {
        if (Boolean.TRUE.equals(request.shiftActivities())) {
            throw new InvalidTripException("shiftActivities only applies when updating a trip");
        }
        var created = createTripUseCase.executeWithTravelers(principal, request.toDetails(), request.toTravelerSelections());
        Trip trip = created.trip();
        URI location = ServletUriComponentsBuilder.fromCurrentRequestUri()
                .path("/{id}")
                .buildAndExpand(trip.id())
                .toUri();
        return ResponseEntity.created(location).body(TripResponse.from(trip, tripCalendar.resolve(null), created.namedCount()));
    }

    @GetMapping
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    @Operation(summary = "List trips filtered by derived status")
    public TripPageResponse listTrips(
            @AuthenticationPrincipal AuthPrincipal principal,
            @Parameter(
                            description = "Derived status filter",
                            schema =
                                    @Schema(
                                            type = "string",
                                            allowableValues = {"all", "active", "future", "past"},
                                            defaultValue = "all"))
                    @RequestParam(defaultValue = "all")
                    TripFilter filter,
            @Parameter(description = "Zero-based page index (negative values become 0)")
                    @RequestParam(defaultValue = "0")
                    int page,
            @Parameter(description = "Page size 1-200 (out-of-range values become 20)")
                    @RequestParam(defaultValue = "20")
                    int size,
            @Parameter(description = TODAY_DESCRIPTION, example = "2027-03-15")
                    @RequestParam(required = false)
                    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
                    LocalDate today) {
        LocalDate referenceDate = tripCalendar.resolve(today);
        var result = listTripsUseCase.execute(principal, filter, referenceDate, page, size);
        var counts = travelers.countsForTrips(result.items());
        return TripPageResponse.from(result, referenceDate, counts);
    }

    @GetMapping("/traveler-sources")
    @Operation(summary = "List owned, ended trips that have named travelers to reuse")
    public Page<Source> travelerSources(@AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        if (q.length() > 100) throw new com.poente.api.trips.domain.InvalidTripException("Trip name query is too long");
        return savedTravelers.sources(principal, q, page, size);
    }

    @GetMapping("/{tripId}")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    @Operation(summary = "Fetch a trip")
    public TripResponse getTrip(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @Parameter(description = TODAY_DESCRIPTION, example = "2027-03-15")
                    @RequestParam(required = false)
                    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
                    LocalDate today) {
        Trip trip = getTripUseCase.execute(principal, tripId);
        return TripResponse.from(trip, tripCalendar.resolve(today), namedCount(trip));
    }

    @PutMapping("/{tripId}")
    @Transactional
    @Operation(summary = "Replace every editable field of a trip")
    public TripResponse updateTrip(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @Valid @RequestBody TripRequest request) {
        if (request.travelers() != null) {
            throw new InvalidTripException("Update the named roster through the travelers resource");
        }
        boolean editManualCount = request.profile() != null && request.profile().manualTravelerCount() != null;
        boolean shiftActivities = Boolean.TRUE.equals(request.shiftActivities());
        Trip trip = updateTripUseCase.execute(principal, tripId, request.toDetails(), editManualCount, shiftActivities);
        return TripResponse.from(trip, tripCalendar.resolve(null), namedCount(trip));
    }

    private int namedCount(Trip trip) {
        return travelers.countsForTrips(List.of(trip)).getOrDefault(trip.id(), 0);
    }

    @DeleteMapping("/{tripId}")
    @Operation(summary = "Delete a trip")
    public ResponseEntity<Void> deleteTrip(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        deleteTripUseCase.execute(principal, tripId);
        return ResponseEntity.noContent().build();
    }
}
