package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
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
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Replaces every editable field of a trip owned by the authenticated user. */
@Service
public class UpdateTripUseCase {

    /** Dry-run result carrying the updated trip and how many activities would be shifted. */
    public record Preview(Trip trip, int shiftedActivitiesCount) {}

    private record Plan(Trip trip, List<Activity> shiftedActivities) {}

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
        return execute(principal, tripId, details, false, false);
    }

    @Transactional
    public Trip execute(AuthPrincipal principal, UUID tripId, TripDetails details, boolean editManualCount) {
        return execute(principal, tripId, details, editManualCount, false);
    }

    @Transactional
    public Trip execute(
            AuthPrincipal principal,
            UUID tripId,
            TripDetails details,
            boolean editManualCount,
            boolean shiftActivities) {
        Trip existing = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Plan plan = plan(existing, details, editManualCount, shiftActivities, Instant.now(clock));
        Trip saved = tripRepository.save(plan.trip());
        if (!plan.shiftedActivities().isEmpty()) {
            activityRepository.saveAll(plan.shiftedActivities());
        }
        return saved;
    }

    @Transactional(readOnly = true, noRollbackFor = {TripDatesConflictWithActivitiesException.class, InvalidTripException.class})
    public Trip preview(AuthPrincipal principal, UUID tripId, TripDetails details, boolean editManualCount) {
        return previewWithImpact(principal, tripId, details, editManualCount, false).trip();
    }

    @Transactional(readOnly = true, noRollbackFor = {TripDatesConflictWithActivitiesException.class, InvalidTripException.class})
    public Preview previewWithImpact(
            AuthPrincipal principal,
            UUID tripId,
            TripDetails details,
            boolean editManualCount,
            boolean shiftActivities) {
        Trip existing = tripRepository.findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Plan plan = plan(existing, details, editManualCount, shiftActivities, Instant.now(clock));
        return new Preview(plan.trip(), plan.shiftedActivities().size());
    }

    private Plan plan(
            Trip existing,
            TripDetails details,
            boolean editManualCount,
            boolean shiftActivities,
            Instant now) {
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
                now,
                details.defaultCurrency() == null ? existing.defaultCurrency() : details.defaultCurrency());
        if (!updated.defaultCurrency().equals(existing.defaultCurrency())
                && (activityRepository.hasRecordedCosts(existing.id())
                        || expenseRepository.hasRecordedCosts(existing.id()))) {
            throw new CurrencyLocked();
        }
        long deltaDays = ChronoUnit.DAYS.between(existing.startDate(), updated.startDate());
        if (shiftActivities && deltaDays != 0) {
            List<Activity> shifted = activityRepository.findAllByTripId(existing.id()).stream()
                    .map(activity -> activity.shiftDays(deltaDays, now))
                    .toList();
            long outside = shifted.stream()
                    .filter(activity -> activity.startDate().isBefore(updated.startDate())
                            || activity.endDate().isAfter(updated.endDate()))
                    .count();
            if (outside > 0) {
                throw new TripDatesConflictWithActivitiesException(outside);
            }
            return new Plan(updated, shifted);
        }
        long affectedActivitiesCount =
                activityRepository.countOutsideDateRange(existing.id(), updated.startDate(), updated.endDate());
        if (affectedActivitiesCount > 0) {
            throw new TripDatesConflictWithActivitiesException(affectedActivitiesCount);
        }
        return new Plan(updated, List.of());
    }
}
