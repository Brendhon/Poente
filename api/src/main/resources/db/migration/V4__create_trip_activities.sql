CREATE TABLE trip_activities (
    id UUID PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    type VARCHAR(32) NOT NULL,
    sub_type VARCHAR(64),
    title VARCHAR(200) NOT NULL,
    place_snapshot JSONB,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    start_time TIME,
    end_time TIME,
    notes VARCHAR(2000),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_trip_activities_type
        CHECK (type IN ('accommodation', 'transportation', 'food', 'leisure', 'other')),
    CONSTRAINT ck_trip_activities_date_range CHECK (end_date >= start_date),
    CONSTRAINT ck_trip_activities_end_requires_start CHECK (end_time IS NULL OR start_time IS NOT NULL),
    CONSTRAINT ck_trip_activities_same_day_time_order
        CHECK (start_date <> end_date OR start_time IS NULL OR end_time IS NULL OR end_time > start_time)
);

CREATE INDEX idx_trip_activities_trip_dates ON trip_activities (trip_id, start_date, end_date);
