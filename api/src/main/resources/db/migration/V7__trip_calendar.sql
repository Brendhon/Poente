CREATE TABLE trip_calendars (
    trip_id UUID PRIMARY KEY REFERENCES trips (id) ON DELETE CASCADE,
    generation UUID NOT NULL UNIQUE,
    time_zone VARCHAR(100) NOT NULL
);
