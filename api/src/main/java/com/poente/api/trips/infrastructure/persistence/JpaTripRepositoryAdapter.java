package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripFilter;
import com.poente.api.trips.domain.TripPage;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JpaTripRepositoryAdapter implements TripRepository {

    private static final Sort UPCOMING_FIRST = Sort.by(Sort.Order.asc("startDate"), Sort.Order.asc("id"));
    private static final Sort MOST_RECENT_FIRST = Sort.by(Sort.Order.desc("startDate"), Sort.Order.asc("id"));

    private final SpringDataTripRepository jpaRepository;

    public JpaTripRepositoryAdapter(SpringDataTripRepository jpaRepository) {
        this.jpaRepository = jpaRepository;
    }

    @Override
    @Transactional
    public Trip save(Trip trip) {
        var entity = TripEntity.fromDomain(trip);
        return (trip.createdAt().equals(trip.updatedAt())
                        ? jpaRepository.saveAndFlush(entity)
                        : jpaRepository.save(entity))
                .toDomain();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Trip> findByIdAndOwner(UUID tripId, UUID ownerUserId) {
        return jpaRepository.findByIdAndOwnerUserId(tripId, ownerUserId).map(TripEntity::toDomain);
    }

    @Override
    @Transactional
    public Optional<Trip> findByIdAndOwnerForUpdate(UUID tripId, UUID ownerUserId) {
        return jpaRepository.findByIdAndOwnerForUpdate(tripId, ownerUserId).map(TripEntity::toDomain);
    }

    @Override
    @Transactional(readOnly = true)
    public TripPage findPage(UUID ownerUserId, TripFilter filter, LocalDate today, int page, int size) {
        PageRequest pageRequest = PageRequest.of(page, size, filter == TripFilter.PAST ? MOST_RECENT_FIRST : UPCOMING_FIRST);
        Page<TripEntity> result =
                switch (filter) {
                    case ALL -> jpaRepository.findByOwnerUserId(ownerUserId, pageRequest);
                    case PAST -> jpaRepository.findByOwnerUserIdAndEndDateBefore(ownerUserId, today, pageRequest);
                    case FUTURE -> jpaRepository.findByOwnerUserIdAndStartDateAfter(ownerUserId, today, pageRequest);
                    case ACTIVE ->
                        jpaRepository.findByOwnerUserIdAndStartDateLessThanEqualAndEndDateGreaterThanEqual(
                                ownerUserId, today, today, pageRequest);
                };
        return new TripPage(
                result.getContent().stream().map(TripEntity::toDomain).toList(),
                result.getTotalElements(),
                page,
                size);
    }

    @Override
    @Transactional
    public boolean deleteByIdAndOwner(UUID tripId, UUID ownerUserId) {
        return jpaRepository.deleteByIdAndOwner(tripId, ownerUserId) > 0;
    }
}
