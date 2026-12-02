ALTER TABLE trips
    ADD COLUMN default_currency VARCHAR(3) NOT NULL DEFAULT 'BRL'
        CHECK (default_currency ~ '^[A-Z]{3}$');

ALTER TABLE trip_activities
    ADD COLUMN cost_amount NUMERIC(16, 4) CHECK (cost_amount >= 0);
