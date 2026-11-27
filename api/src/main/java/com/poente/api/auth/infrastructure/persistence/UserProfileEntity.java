package com.poente.api.auth.infrastructure.persistence;

import com.poente.api.auth.domain.MobilityAccessibility;
import com.poente.api.auth.domain.TravelPace;
import com.poente.api.auth.domain.UserProfile;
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
@Table(name = "user_profiles")
public class UserProfileEntity {

    @Id
    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "mobility_accessibility", nullable = false, length = 32)
    private String mobilityAccessibility;

    @Column(name = "mobility_accessibility_note", length = 500)
    private String mobilityAccessibilityNote;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "travel_interests", nullable = false, columnDefinition = "text[]")
    private List<String> travelInterests;

    @Column(name = "preferred_pace", length = 16)
    private String preferredPace;

    @Column(name = "onboarding_completed_at")
    private Instant onboardingCompletedAt;

    @Column(name = "onboarding_skipped_at")
    private Instant onboardingSkippedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected UserProfileEntity() {}

    static UserProfileEntity fromDomain(UserProfile profile) {
        UserProfileEntity entity = new UserProfileEntity();
        entity.userId = profile.userId();
        entity.birthDate = profile.birthDate();
        entity.mobilityAccessibility = profile.mobilityAccessibility().code();
        entity.mobilityAccessibilityNote = profile.mobilityAccessibilityNote();
        entity.travelInterests = new ArrayList<>(profile.travelInterests());
        entity.preferredPace = profile.preferredPace() != null ? profile.preferredPace().code() : null;
        entity.onboardingCompletedAt = profile.onboardingCompletedAt();
        entity.onboardingSkippedAt = profile.onboardingSkippedAt();
        entity.createdAt = profile.createdAt();
        entity.updatedAt = profile.updatedAt();
        return entity;
    }

    UserProfile toDomain() {
        return new UserProfile(
                userId,
                birthDate,
                MobilityAccessibility.fromCode(mobilityAccessibility),
                mobilityAccessibilityNote,
                travelInterests,
                preferredPace != null ? TravelPace.fromCode(preferredPace) : null,
                onboardingCompletedAt,
                onboardingSkippedAt,
                createdAt,
                updatedAt);
    }
}
