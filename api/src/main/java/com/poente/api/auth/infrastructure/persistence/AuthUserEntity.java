package com.poente.api.auth.infrastructure.persistence;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.shared.i18n.SupportedLocale;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
public class AuthUserEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "google_sub", nullable = false, unique = true, length = 255)
    private String googleSub;

    @Column(name = "email", nullable = false, length = 320)
    private String email;

    @Column(name = "name", nullable = false, length = 255)
    private String name;

    @Column(name = "picture_url", length = 2048)
    private String pictureUrl;

    @Column(name = "preferred_locale", length = 5)
    private String preferredLocale;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AuthUserEntity() {}

    public AuthUser toDomain() {
        SupportedLocale resolvedLocale = preferredLocale == null
                ? null
                : SupportedLocale.fromCode(preferredLocale)
                        .orElseThrow(() -> new IllegalStateException(
                                "Unsupported stored preferred_locale: " + preferredLocale));
        return new AuthUser(id, googleSub, email, name, pictureUrl, resolvedLocale, createdAt, updatedAt);
    }

    public UUID getId() {
        return id;
    }

    public String getGoogleSub() {
        return googleSub;
    }

    public String getEmail() {
        return email;
    }

    public String getName() {
        return name;
    }

    public String getPictureUrl() {
        return pictureUrl;
    }

    public String getPreferredLocale() {
        return preferredLocale;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
