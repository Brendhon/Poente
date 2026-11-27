package com.poente.api.trips.domain.port;

import com.poente.api.trips.domain.Activity;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Activity persistence port scoped by owning trip. */
public interface ActivityRepository {

    Activity save(Activity activity);

    Optional<Activity> findByIdAndTripId(UUID activityId, UUID tripId);

    List<Activity> findAllByTripId(UUID tripId);

    boolean deleteByIdAndTripId(UUID activityId, UUID tripId);

    long countOutsideDateRange(UUID tripId, LocalDate startDate, LocalDate endDate);
}
