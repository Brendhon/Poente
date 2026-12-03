package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.BudgetTier;
import com.poente.api.trips.domain.GroupComposition;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripCountry;
import com.poente.api.trips.domain.TripPace;
import com.poente.api.trips.domain.TripProfile;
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

    @Column(name = "traveler_count")
    private Integer travelerCount;

    @Column(name = "group_composition", length = 32)
    private String groupComposition;

    @Column(name = "budget_tier", length = 16)
    private String budgetTier;

    @Column(name = "pace", length = 16)
    private String pace;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "trip_interests", nullable = false, columnDefinition = "text[]")
    private List<String> tripInterests;

    @Column(name = "group_constraints", length = 500)
    private String groupConstraints;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "default_currency", nullable = false, length = 3)
    private String defaultCurrency;

    protected TripEntity() {}

    static TripEntity fromDomain(Trip trip) {
        TripEntity entity = new TripEntity();
        TripProfile profile = trip.profile();
        entity.id = trip.id();
        entity.ownerUserId = trip.ownerUserId();
        entity.name = trip.name();
        entity.description = trip.description();
        entity.countryCode = trip.country().code();
        entity.countryName = trip.country().name();
        entity.destinations = new ArrayList<>(trip.destinations());
        entity.startDate = trip.startDate();
        entity.endDate = trip.endDate();
        entity.travelerCount = profile.travelerCount();
        entity.groupComposition = profile.groupComposition() != null ? profile.groupComposition().code() : null;
        entity.budgetTier = profile.budgetTier() != null ? profile.budgetTier().code() : null;
        entity.pace = profile.pace() != null ? profile.pace().code() : null;
        entity.tripInterests = new ArrayList<>(profile.tripInterests());
        entity.groupConstraints = profile.groupConstraints();
        entity.createdAt = trip.createdAt();
        entity.updatedAt = trip.updatedAt();
        entity.defaultCurrency = trip.defaultCurrency();
        return entity;
    }

    Trip toDomain() {
        TripProfile profile = new TripProfile(
                travelerCount,
                groupComposition != null ? GroupComposition.fromCode(groupComposition) : null,
                budgetTier != null ? BudgetTier.fromCode(budgetTier) : null,
                pace != null ? TripPace.fromCode(pace) : null,
                tripInterests,
                groupConstraints);
        return new Trip(
                id,
                ownerUserId,
                name,
                description,
                new TripCountry(countryCode, countryName),
                destinations,
                startDate,
                endDate,
                profile,
                createdAt,
                updatedAt,
                defaultCurrency);
    }
}
