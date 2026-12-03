ALTER TABLE trip_shares
    ADD COLUMN traveler_visibility TEXT NOT NULL DEFAULT 'none'
    CHECK (traveler_visibility IN ('none', 'count', 'names'));
