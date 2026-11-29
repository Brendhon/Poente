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
