package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.PreviousPlaces;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.port.ActivityRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JpaActivityRepositoryAdapter implements ActivityRepository {

    private final SpringDataActivityRepository jpaRepository;

    public JpaActivityRepositoryAdapter(SpringDataActivityRepository jpaRepository) {
        this.jpaRepository = jpaRepository;
    }

    @Override
    @Transactional
    public Activity save(Activity activity) {
        return jpaRepository.save(ActivityEntity.fromDomain(activity)).toDomain();
    }

    @Override
    @Transactional
    public List<Activity> saveAll(List<Activity> activities) {
        if (activities.isEmpty()) {
            return List.of();
        }
        List<ActivityEntity> entities = activities.stream().map(ActivityEntity::fromDomain).toList();
        return jpaRepository.saveAll(entities).stream().map(ActivityEntity::toDomain).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Activity> findByIdAndTripId(UUID activityId, UUID tripId) {
        return jpaRepository.findByIdAndTripId(activityId, tripId).map(ActivityEntity::toDomain);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Activity> findAllByTripId(UUID tripId) {
        return jpaRepository.findByTripIdOrderByStartDateAscCreatedAtAscIdAsc(tripId).stream()
                .map(ActivityEntity::toDomain)
                .toList();
    }

    @Override
    @Transactional
    public boolean deleteByIdAndTripId(UUID activityId, UUID tripId) {
        return jpaRepository.deleteByIdAndTripId(activityId, tripId) > 0;
    }

    @Override
    @Transactional(readOnly = true)
    public boolean hasRecordedCosts(UUID tripId) {
        return jpaRepository.existsByTripIdAndCostAmountIsNotNull(tripId);
    }

    @Override
    @Transactional(readOnly = true)
    public long countOutsideDateRange(UUID tripId, LocalDate startDate, LocalDate endDate) {
        return jpaRepository.countOutsideDateRange(tripId, startDate, endDate);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PreviousPlaces.Source> findPlacedInOtherTrips(
            UUID ownerUserId, UUID excludedTripId, String countryCode, int limit) {
        return jpaRepository
                .findPlacedInOtherTrips(ownerUserId, excludedTripId, countryCode, PageRequest.of(0, limit))
                .stream()
                .map(row -> {
                    Activity activity = ((ActivityEntity) row[0]).toDomain();
                    Trip trip = ((TripEntity) row[1]).toDomain();
                    return new PreviousPlaces.Source(
                            activity.place(),
                            trip.name(),
                            trip.country().code(),
                            trip.destinations(),
                            activity.updatedAt());
                })
                .toList();
    }
}
