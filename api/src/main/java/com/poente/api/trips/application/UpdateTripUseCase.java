package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripBudget.CurrencyLocked;
import com.poente.api.trips.domain.TripDatesConflictWithActivitiesException;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.TripProfile;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripExpenseRepository;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Replaces every editable field of a trip owned by the authenticated user. */
@Service
public class UpdateTripUseCase {

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;
    private final TripExpenseRepository expenseRepository;
    private final Clock clock;
    private final TripTravelerRepository travelers;

    public UpdateTripUseCase(
            TripRepository tripRepository,
            ActivityRepository activityRepository,
            TripExpenseRepository expenseRepository,
            TripTravelerRepository travelers,
            Clock clock) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
        this.expenseRepository = expenseRepository;
        this.clock = clock;
        this.travelers = travelers;
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, UUID tripId, TripDetails details) {
        return execute(principal, tripId, details, false);
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, UUID tripId, TripDetails details, boolean editManualCount) {
        Trip existing = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return tripRepository.save(validate(existing, details, editManualCount));
    }

    @Transactional(readOnly = true, noRollbackFor = {TripDatesConflictWithActivitiesException.class, InvalidTripException.class})
    public Trip preview(AuthPrincipal principal, UUID tripId, TripDetails details, boolean editManualCount) {
        Trip existing = tripRepository.findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return validate(existing, details, editManualCount);
    }

    private Trip validate(Trip existing, TripDetails details, boolean editManualCount) {
        var profile = details.profile() == null ? TripProfile.empty() : details.profile();
        int namedCount = travelers.countByTrip(List.of(existing.id())).getOrDefault(existing.id(), 0);
        if (namedCount > 0 && !editManualCount) {
            profile = profile.withTravelerCount(existing.profile().travelerCount());
        }
        profile.validateTravelerCount(namedCount);
        Trip updated = existing.withDetails(
                details.name(),
                details.description(),
                details.country(),
                details.destinations(),
                details.startDate(),
                details.endDate(),
                profile,
                Instant.now(clock),
                details.defaultCurrency() == null ? existing.defaultCurrency() : details.defaultCurrency());
        if (!updated.defaultCurrency().equals(existing.defaultCurrency())
                && (activityRepository.hasRecordedCosts(existing.id())
                        || expenseRepository.hasRecordedCosts(existing.id()))) {
            throw new CurrencyLocked();
        }
        long affectedActivitiesCount =
                activityRepository.countOutsideDateRange(existing.id(), updated.startDate(), updated.endDate());
        if (affectedActivitiesCount > 0) {
            throw new TripDatesConflictWithActivitiesException(affectedActivitiesCount);
        }
        return updated;
    }
}
