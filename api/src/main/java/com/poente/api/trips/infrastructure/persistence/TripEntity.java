package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripCountry;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "trips")
public class TripEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "owner_user_id", nullable = false, updatable = false)
    private UUID ownerUserId;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "description", length = 1000)
    private String description;

    @Column(name = "country_code", nullable = false, length = 2)
    private String countryCode;

    @Column(name = "country_name", nullable = false, length = 100)
    private String countryName;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "destinations", nullable = false, columnDefinition = "text[]")
    private List<String> destinations;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected TripEntity() {}

    static TripEntity fromDomain(Trip trip) {
        TripEntity entity = new TripEntity();
        entity.id = trip.id();
        entity.ownerUserId = trip.ownerUserId();
        entity.name = trip.name();
        entity.description = trip.description();
        entity.countryCode = trip.country().code();
        entity.countryName = trip.country().name();
        entity.destinations = new ArrayList<>(trip.destinations());
        entity.startDate = trip.startDate();
        entity.endDate = trip.endDate();
        entity.createdAt = trip.createdAt();
        entity.updatedAt = trip.updatedAt();
        return entity;
    }

    Trip toDomain() {
        return new Trip(
                id,
                ownerUserId,
                name,
                description,
                new TripCountry(countryCode, countryName),
                destinations,
                startDate,
                endDate,
                createdAt,
                updatedAt);
    }
}
