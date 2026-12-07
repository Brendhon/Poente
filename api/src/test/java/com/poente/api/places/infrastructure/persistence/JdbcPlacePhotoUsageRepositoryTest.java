package com.poente.api.places.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.YearMonth;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class JdbcPlacePhotoUsageRepositoryTest {

    @Autowired
    private JdbcPlacePhotoUsageRepository repository;

    @Autowired
    private JdbcClient db;

    /** A month no real request reaches, cleared with the next one in case an earlier run used it. */
    private YearMonth isolatedMonth() {
        YearMonth month = YearMonth.of(
                ThreadLocalRandom.current().nextInt(3000, 9000), ThreadLocalRandom.current().nextInt(1, 13));
        db.sql("delete from place_photo_usage where month in (?, ?)")
                .params(month.atDay(1), month.plusMonths(1).atDay(1))
                .update();
        return month;
    }

    private int billedCount(YearMonth month) {
        return db.sql("select billed_count from place_photo_usage where month = ?")
                .param(month.atDay(1))
                .query(Integer.class)
                .single();
    }

    @Test
    void countsUpToTheBudgetAndNoFurther() {
        YearMonth month = isolatedMonth();

        assertThat(repository.recordBilledPhoto(month, 2)).isTrue();
        assertThat(repository.recordBilledPhoto(month, 2)).isTrue();
        assertThat(repository.recordBilledPhoto(month, 2)).isFalse();

        assertThat(billedCount(month)).isEqualTo(2);
        assertThat(repository.recordBilledPhoto(month.plusMonths(1), 2)).isTrue();
        assertThat(billedCount(month.plusMonths(1))).isEqualTo(1);
    }

    @Test
    void concurrentRequestsNeverCountPastTheBudget() {
        YearMonth month = isolatedMonth();

        long recorded = IntStream.range(0, 20)
                .parallel()
                .filter(i -> repository.recordBilledPhoto(month, 5))
                .count();

        assertThat(recorded).isEqualTo(5);
        assertThat(billedCount(month)).isEqualTo(5);
    }

    @Test
    void zeroBudgetCountsNothing() {
        YearMonth month = isolatedMonth();

        assertThat(repository.recordBilledPhoto(month, 0)).isFalse();
        assertThat(db.sql("select count(*) from place_photo_usage where month = ?")
                        .param(month.atDay(1))
                        .query(Integer.class)
                        .single())
                .isZero();
    }

    @Test
    void budgetWarningIsClaimedOncePerMonth() {
        YearMonth month = isolatedMonth();
        repository.recordBilledPhoto(month, 1);

        assertThat(repository.claimBudgetWarning(month)).isTrue();
        assertThat(repository.claimBudgetWarning(month)).isFalse();
        assertThat(billedCount(month)).isEqualTo(1);

        // A month with no counted photo (a zero budget) still warns once.
        YearMonth empty = month.plusMonths(1);
        assertThat(repository.claimBudgetWarning(empty)).isTrue();
        assertThat(repository.claimBudgetWarning(empty)).isFalse();
    }
}
