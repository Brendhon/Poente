package com.poente.api.auth.infrastructure.persistence;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SpringDataAuthUserRepository extends JpaRepository<AuthUserEntity, UUID> {

    @Query(
            value = """
                    INSERT INTO users (id, google_sub, email, name, picture_url, created_at, updated_at)
                    VALUES (:id, :googleSub, :email, :name, CAST(:pictureUrl AS VARCHAR(2048)), :now, :now)
                    ON CONFLICT (google_sub) DO UPDATE
                    SET email = EXCLUDED.email,
                        name = EXCLUDED.name,
                        picture_url = EXCLUDED.picture_url,
                        updated_at = EXCLUDED.updated_at
                    RETURNING *
                    """,
            nativeQuery = true)
    AuthUserEntity upsert(
            @Param("id") UUID id,
            @Param("googleSub") String googleSub,
            @Param("email") String email,
            @Param("name") String name,
            @Param("pictureUrl") String pictureUrl,
            @Param("now") Instant now);
}
