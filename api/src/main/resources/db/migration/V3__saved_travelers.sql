CREATE TABLE saved_travelers (
    id UUID PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL CHECK (length(btrim(name)) > 0),
    age_group VARCHAR(16),
    notes VARCHAR(500),
    preferred_pace VARCHAR(16),
    mobility_accessibility VARCHAR(24),
    travel_interests TEXT[] NOT NULL DEFAULT '{}'
);

CREATE INDEX saved_travelers_by_owner ON saved_travelers (owner_user_id, lower(name), id);

ALTER TABLE trip_travelers
    ADD COLUMN person_key UUID,
    ADD COLUMN preferred_pace VARCHAR(16),
    ADD COLUMN mobility_accessibility VARCHAR(24),
    ADD COLUMN travel_interests TEXT[] NOT NULL DEFAULT '{}';

CREATE UNIQUE INDEX trip_travelers_unique_person ON trip_travelers (trip_id, coalesce(person_key, id));
