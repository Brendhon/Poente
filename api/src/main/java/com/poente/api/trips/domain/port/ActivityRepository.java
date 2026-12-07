package com.poente.api.trips.domain.port;

import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.PreviousPlaces;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Activity persistence port scoped by owning trip. */
public interface ActivityRepository {

    Activity save(Activity activity);

    List<Activity> saveAll(List<Activity> activities);

    Optional<Activity> findByIdAndTripId(UUID activityId, UUID tripId);

    List<Activity> findAllByTripId(UUID tripId);

    boolean deleteByIdAndTripId(UUID activityId, UUID tripId);

    boolean hasRecordedCosts(UUID tripId);

    long countOutsideDateRange(UUID tripId, LocalDate startDate, LocalDate endDate);

    /**
     * Placed activities of the owner's trips other than {@code excludedTripId}: trips in
     * {@code countryCode} first, so the limit keeps the relevant ones, then latest update first.
     */
    List<PreviousPlaces.Source> findPlacedInOtherTrips(
            UUID ownerUserId, UUID excludedTripId, String countryCode, int limit);
}
