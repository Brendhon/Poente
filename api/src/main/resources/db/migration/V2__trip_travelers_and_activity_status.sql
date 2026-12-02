CREATE TABLE trip_travelers (
    id UUID PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (length(btrim(name)) > 0),
    age_group VARCHAR(16) CHECK (age_group IN ('child', 'teen', 'adult', 'older_adult')),
    notes VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX trip_travelers_by_trip ON trip_travelers (trip_id, created_at, id);

ALTER TABLE trip_activities ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'idea';
ALTER TABLE trip_activities ADD CONSTRAINT ck_trip_activities_status
    CHECK (status IN ('idea', 'quoted', 'chosen', 'booked'));
