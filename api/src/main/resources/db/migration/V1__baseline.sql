-- Consolidated Poente initial schema baseline (pre-first-deploy).
-- Never edit this file or any released migration; add V2, V3, etc.

CREATE TABLE users (
    id UUID PRIMARY KEY,
    google_sub VARCHAR(255) NOT NULL,
    email VARCHAR(320) NOT NULL,
    name VARCHAR(255) NOT NULL,
    picture_url VARCHAR(2048),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    deletion_nonce VARCHAR(64),
    deletion_nonce_expires_at TIMESTAMPTZ,
    CONSTRAINT uq_users_google_sub UNIQUE (google_sub)
);

CREATE INDEX idx_users_email ON users (email);

CREATE TABLE user_profiles (
    user_id UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    birth_date DATE,
    mobility_accessibility VARCHAR(32) NOT NULL DEFAULT 'none',
    mobility_accessibility_note VARCHAR(500),
    travel_interests TEXT[] NOT NULL DEFAULT '{}',
    preferred_pace VARCHAR(16),
    onboarding_completed_at TIMESTAMPTZ,
    onboarding_skipped_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_user_profiles_mobility_accessibility CHECK (
        mobility_accessibility IN ('none', 'limited_walking', 'wheelchair', 'stroller', 'other')
    ),
    CONSTRAINT ck_user_profiles_preferred_pace CHECK (
        preferred_pace IS NULL OR preferred_pace IN ('relaxed', 'balanced', 'intense')
    )
);

CREATE TABLE trips (
    id UUID PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(1000),
    country_code VARCHAR(2) NOT NULL,
    country_name VARCHAR(100) NOT NULL,
    destinations TEXT[] NOT NULL DEFAULT '{}',
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    traveler_count INTEGER,
    group_composition VARCHAR(32),
    budget_tier VARCHAR(16),
    pace VARCHAR(16),
    trip_interests TEXT[] NOT NULL DEFAULT '{}',
    group_constraints VARCHAR(500),
    CONSTRAINT ck_trips_date_range CHECK (end_date >= start_date),
    CONSTRAINT ck_trips_traveler_count CHECK (
        traveler_count IS NULL OR (traveler_count >= 1 AND traveler_count <= 99)
    ),
    CONSTRAINT ck_trips_group_composition CHECK (
        group_composition IS NULL OR group_composition IN ('solo', 'couple', 'family_with_kids', 'friends', 'group')
    ),
    CONSTRAINT ck_trips_budget_tier CHECK (
        budget_tier IS NULL OR budget_tier IN ('budget', 'moderate', 'comfort', 'luxury')
    ),
    CONSTRAINT ck_trips_pace CHECK (
        pace IS NULL OR pace IN ('relaxed', 'balanced', 'intense')
    )
);

CREATE INDEX idx_trips_owner_start ON trips (owner_user_id, start_date);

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

CREATE TABLE assistant_conversations (
    id uuid PRIMARY KEY,
    owner_user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    trip_id uuid REFERENCES trips ON DELETE CASCADE,
    archived boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now(),
    compaction_lease uuid,
    compaction_expires_at timestamptz,
    compacted_summary text NOT NULL DEFAULT '',
    compacted_until_message_id bigint NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX assistant_active_scope ON assistant_conversations
    (owner_user_id, trip_id) NULLS NOT DISTINCT WHERE NOT archived;

CREATE TABLE assistant_messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id uuid NOT NULL REFERENCES assistant_conversations ON DELETE CASCADE,
    client_message_id uuid NOT NULL,
    question text NOT NULL,
    answer text,
    status text NOT NULL CHECK (status IN ('pending', 'completed', 'failed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    blocks jsonb NOT NULL DEFAULT '[]',
    UNIQUE (conversation_id, client_message_id)
);

CREATE UNIQUE INDEX assistant_one_pending ON assistant_messages (conversation_id) WHERE status = 'pending';
CREATE INDEX assistant_messages_history ON assistant_messages (conversation_id, id);

CREATE TABLE assistant_proposals (
    id uuid PRIMARY KEY,
    message_id bigint UNIQUE NOT NULL REFERENCES assistant_messages ON DELETE CASCADE,
    revision integer NOT NULL DEFAULT 1,
    items jsonb NOT NULL
);

CREATE TABLE assistant_decisions (
    owner_user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    decision_id uuid NOT NULL,
    proposal_id uuid NOT NULL,
    request jsonb NOT NULL,
    response jsonb NOT NULL,
    PRIMARY KEY (owner_user_id, decision_id)
);

-- One row per Atlas provider call. message_id is null for a manual compaction, which belongs to no
-- turn; rows live as long as their conversation. failure holds a category, never provider text.
CREATE TABLE assistant_usage (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id uuid NOT NULL REFERENCES assistant_conversations ON DELETE CASCADE,
    message_id bigint REFERENCES assistant_messages ON DELETE CASCADE,
    operation text NOT NULL CHECK (operation IN ('CLASSIFY', 'PLAN', 'SEARCH', 'REPLY', 'COMPACT')),
    model text NOT NULL,
    input_tokens integer,
    output_tokens integer,
    reasoning_tokens integer,
    latency_ms integer NOT NULL,
    searches integer NOT NULL DEFAULT 0,
    failure text CHECK (failure IN ('TRUNCATED', 'TIMEOUT', 'PROVIDER', 'INVALID_PLAN')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX assistant_usage_conversation ON assistant_usage (conversation_id, id);
CREATE INDEX assistant_usage_message ON assistant_usage (message_id);
