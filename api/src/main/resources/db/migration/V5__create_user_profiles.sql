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
