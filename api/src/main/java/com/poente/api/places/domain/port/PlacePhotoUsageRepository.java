package com.poente.api.places.domain.port;

import java.time.YearMonth;

/** Persisted count of billed photo requests per month, shared by every API instance. */
public interface PlacePhotoUsageRepository {

    /**
     * Atomically counts one billed photo for {@code month} when the count is still below
     * {@code monthlyBudget}.
     *
     * @return false, counting nothing, when the budget is already used up
     */
    boolean recordBilledPhoto(YearMonth month, int monthlyBudget);

    /** @return true only for the first caller in {@code month}, so the cap is logged once. */
    boolean claimBudgetWarning(YearMonth month);
}
