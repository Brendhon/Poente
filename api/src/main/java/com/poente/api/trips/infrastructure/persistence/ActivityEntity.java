package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityStatus;
import com.poente.api.trips.domain.ActivityType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "trip_activities")
public class ActivityEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "trip_id", nullable = false, updatable = false)
    private UUID tripId;

    @Column(name = "type", nullable = false, length = 32)
    private String type;

    @Column(name = "sub_type", length = 64)
    private String subType;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "place_snapshot", columnDefinition = "jsonb")
    private ActivityPlaceSnapshotJson placeSnapshot;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    @Column(name = "start_time")
    private LocalTime startTime;

    @Column(name = "end_time")
    private LocalTime endTime;

    @Column(name = "notes", length = 2000)
    private String notes;

    @Column(name = "status", nullable = false, length = 16)
    private String status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "cost_amount", precision = 16, scale = 4)
    private BigDecimal costAmount;

    @Column(name = "place_lookup_attempted_at")
    private Instant placeLookupAttemptedAt;

    protected ActivityEntity() {}

    static ActivityEntity fromDomain(Activity activity) {
        ActivityEntity entity = new ActivityEntity();
        entity.id = activity.id();
        entity.tripId = activity.tripId();
        entity.type = activity.type().wireValue();
        entity.subType = activity.subType();
        entity.title = activity.title();
        entity.placeSnapshot = ActivityPlaceSnapshotJson.fromDomain(activity.place());
        entity.startDate = activity.startDate();
        entity.endDate = activity.endDate();
        entity.startTime = activity.startTime();
        entity.endTime = activity.endTime();
        entity.notes = activity.notes();
        entity.status = activity.status().wireValue();
        entity.createdAt = activity.createdAt();
        entity.updatedAt = activity.updatedAt();
        entity.costAmount = activity.costAmount();
        entity.placeLookupAttemptedAt = activity.placeLookupAttemptedAt();
        return entity;
    }

    Activity toDomain() {
        return new Activity(
                id,
                tripId,
                ActivityType.fromWire(type),
                subType,
                title,
                placeSnapshot == null ? null : placeSnapshot.toDomain(),
                startDate,
                endDate,
                startTime,
                endTime,
                notes,
                ActivityStatus.fromWire(status),
                createdAt,
                updatedAt,
                costAmount == null ? null : costAmount.stripTrailingZeros(),
                placeLookupAttemptedAt);
    }
}
