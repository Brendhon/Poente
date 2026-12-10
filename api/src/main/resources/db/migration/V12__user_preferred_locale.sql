ALTER TABLE users
    ADD COLUMN preferred_locale VARCHAR(5) NULL
    CONSTRAINT chk_users_preferred_locale CHECK (preferred_locale IN ('pt-BR', 'en'));
