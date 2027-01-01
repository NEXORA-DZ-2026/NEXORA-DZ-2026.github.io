-- Metadata-only NEXORA Core audit sink.
-- Apply only to an isolated development database after review.
-- Production grants and retention policy are intentionally not defined here.
CREATE TABLE IF NOT EXISTS nexora_core.audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recorded_at timestamptz NOT NULL,
  component text NOT NULL CHECK (component = 'nexora-core'),
  event text NOT NULL CHECK (event IN ('session_exchange', 'session_refresh', 'session_revoke')),
  outcome text NOT NULL CHECK (outcome IN ('success', 'denied', 'error')),
  request_id varchar(40) NOT NULL CHECK (request_id ~ '^[A-Za-z0-9_-]{1,40}$')
);

CREATE INDEX IF NOT EXISTS audit_events_recorded_at_idx
  ON nexora_core.audit_events (recorded_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_event_outcome_idx
  ON nexora_core.audit_events (event, outcome, recorded_at DESC);

-- Deliberately no subject, email, phone, IP, token, credential, body, or arbitrary JSON columns.
-- Provision INSERT-only application grants and a separately controlled read role after review.
