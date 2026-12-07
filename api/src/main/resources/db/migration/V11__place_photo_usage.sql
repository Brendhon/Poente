-- Billed Google Place Photos requests per calendar month (UTC), for the monthly photo budget.
-- Only numbers live here: photo names and URLs must never be stored.
CREATE TABLE place_photo_usage (
    month DATE PRIMARY KEY CHECK (EXTRACT(DAY FROM month) = 1),
    billed_count INTEGER NOT NULL DEFAULT 0 CHECK (billed_count >= 0),
    budget_warning_logged BOOLEAN NOT NULL DEFAULT FALSE
);
