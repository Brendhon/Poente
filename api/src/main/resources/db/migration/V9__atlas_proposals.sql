ALTER TABLE assistant_messages ADD COLUMN blocks jsonb NOT NULL DEFAULT '[]';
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
