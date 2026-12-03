package com.poente.api.trips.infrastructure.persistence;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataActivityRepository extends JpaRepository<ActivityEntity, UUID> {

    Optional<ActivityEntity> findByIdAndTripId(UUID id, UUID tripId);

    List<ActivityEntity> findByTripIdOrderByStartDateAscCreatedAtAscIdAsc(UUID tripId);

    boolean existsByTripIdAndCostAmountIsNotNull(UUID tripId);

    @Modifying
    @Query("delete from ActivityEntity a where a.id = :id and a.tripId = :tripId")
    int deleteByIdAndTripId(@Param("id") UUID id, @Param("tripId") UUID tripId);

    @Query("""
            select count(a) from ActivityEntity a
            where a.tripId = :tripId and (a.startDate < :startDate or a.endDate > :endDate)
            """)
    long countOutsideDateRange(
            @Param("tripId") UUID tripId,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate);

    @Query("""
            select a, t from ActivityEntity a, TripEntity t
            where a.tripId = t.id and t.ownerUserId = :ownerUserId and t.id <> :excludedTripId
              and a.placeSnapshot is not null
            order by case when t.countryCode = :countryCode then 0 else 1 end, a.updatedAt desc, a.id
            """)
    List<Object[]> findPlacedInOtherTrips(
            @Param("ownerUserId") UUID ownerUserId,
            @Param("excludedTripId") UUID excludedTripId,
            @Param("countryCode") String countryCode,
            Pageable page);
}
