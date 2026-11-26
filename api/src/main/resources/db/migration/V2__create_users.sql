CREATE TABLE users (
    id UUID PRIMARY KEY,
    google_sub VARCHAR(255) NOT NULL,
    email VARCHAR(320) NOT NULL,
    name VARCHAR(255) NOT NULL,
    picture_url VARCHAR(2048),
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_users_google_sub UNIQUE (google_sub)
);

CREATE INDEX idx_users_email ON users (email);
