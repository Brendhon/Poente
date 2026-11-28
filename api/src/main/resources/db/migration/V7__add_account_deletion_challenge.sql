ALTER TABLE users
    ADD COLUMN deletion_nonce VARCHAR(64),
    ADD COLUMN deletion_nonce_expires_at TIMESTAMPTZ;
