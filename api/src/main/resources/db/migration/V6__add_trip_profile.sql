ALTER TABLE trips
    ADD COLUMN traveler_count INTEGER,
    ADD COLUMN group_composition VARCHAR(32),
    ADD COLUMN budget_tier VARCHAR(16),
    ADD COLUMN pace VARCHAR(16),
    ADD COLUMN trip_interests TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN group_constraints VARCHAR(500),
    ADD CONSTRAINT ck_trips_traveler_count CHECK (
        traveler_count IS NULL OR (traveler_count >= 1 AND traveler_count <= 99)
    ),
    ADD CONSTRAINT ck_trips_group_composition CHECK (
        group_composition IS NULL OR group_composition IN ('solo', 'couple', 'family_with_kids', 'friends', 'group')
    ),
    ADD CONSTRAINT ck_trips_budget_tier CHECK (
        budget_tier IS NULL OR budget_tier IN ('budget', 'moderate', 'comfort', 'luxury')
    ),
    ADD CONSTRAINT ck_trips_pace CHECK (
        pace IS NULL OR pace IN ('relaxed', 'balanced', 'intense')
    );
