package com.poente.api.places.infrastructure.persistence;

import com.poente.api.places.domain.port.PlacePhotoUsageRepository;
import java.time.YearMonth;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Each statement is one atomic upsert, so concurrent instances never count past the budget. */
@Repository
public class JdbcPlacePhotoUsageRepository implements PlacePhotoUsageRepository {

    private final JdbcClient db;

    public JdbcPlacePhotoUsageRepository(JdbcClient db) {
        this.db = db;
    }

    @Override
    public boolean recordBilledPhoto(YearMonth month, int monthlyBudget) {
        return db.sql("""
                        insert into place_photo_usage (month, billed_count)
                        select :month, 1 where :budget > 0
                        on conflict (month) do update set billed_count = place_photo_usage.billed_count + 1
                            where place_photo_usage.billed_count < :budget
                        returning billed_count
                        """)
                .param("month", month.atDay(1))
                .param("budget", monthlyBudget)
                .query(Integer.class)
                .optional()
                .isPresent();
    }

    @Override
    public boolean claimBudgetWarning(YearMonth month) {
        return db.sql("""
                        insert into place_photo_usage (month, budget_warning_logged) values (:month, true)
                        on conflict (month) do update set budget_warning_logged = true
                            where not place_photo_usage.budget_warning_logged
                        """)
                .param("month", month.atDay(1))
                .update() == 1;
    }
}
