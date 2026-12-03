CREATE TABLE trip_expenses (
    id UUID PRIMARY KEY,
    trip_id UUID NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(32) NOT NULL
        CHECK (category IN ('accommodation', 'transportation', 'food', 'leisure', 'other')),
    cost_amount NUMERIC(16, 4) NOT NULL CHECK (cost_amount >= 0),
    notes VARCHAR(2000),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_trip_expenses_trip_id ON trip_expenses (trip_id);
