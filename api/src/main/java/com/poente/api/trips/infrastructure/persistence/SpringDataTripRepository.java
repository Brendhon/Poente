package com.poente.api.trips.infrastructure.persistence;

import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataTripRepository extends JpaRepository<TripEntity, UUID> {

    Optional<TripEntity> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from TripEntity t where t.id = :id and t.ownerUserId = :ownerUserId")
    Optional<TripEntity> findByIdAndOwnerForUpdate(
            @Param("id") UUID id, @Param("ownerUserId") UUID ownerUserId);

    Page<TripEntity> findByOwnerUserId(UUID ownerUserId, Pageable pageable);

    Page<TripEntity> findByOwnerUserIdAndEndDateBefore(UUID ownerUserId, LocalDate today, Pageable pageable);

    Page<TripEntity> findByOwnerUserIdAndStartDateAfter(UUID ownerUserId, LocalDate today, Pageable pageable);

    Page<TripEntity> findByOwnerUserIdAndStartDateLessThanEqualAndEndDateGreaterThanEqual(
            UUID ownerUserId, LocalDate startOnOrBefore, LocalDate endOnOrAfter, Pageable pageable);

    @Modifying
    @Query("delete from TripEntity t where t.id = :id and t.ownerUserId = :ownerUserId")
    int deleteByIdAndOwner(@Param("id") UUID id, @Param("ownerUserId") UUID ownerUserId);
}
