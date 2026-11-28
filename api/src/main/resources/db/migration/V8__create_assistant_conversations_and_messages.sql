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
    UNIQUE (conversation_id, client_message_id)
);
CREATE UNIQUE INDEX assistant_one_pending ON assistant_messages (conversation_id) WHERE status = 'pending';
CREATE INDEX assistant_messages_history ON assistant_messages (conversation_id, id);
