CREATE TABLE trip_shares (
    trip_id UUID PRIMARY KEY REFERENCES trips (id) ON DELETE CASCADE,
    token VARCHAR(43) NOT NULL UNIQUE,
    include_costs BOOLEAN NOT NULL
);
