-- NEXORA Core session store.
-- Apply only to an isolated development database after review.
-- Never apply to the production Supabase project as part of this PR.
CREATE SCHEMA IF NOT EXISTS nexora_core;

CREATE TABLE IF NOT EXISTS nexora_core.sessions (
  id uuid PRIMARY KEY,
  family_id uuid NOT NULL,
  subject text NOT NULL,
  tenant_id text NOT NULL,
  roles jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  current_refresh_hash char(64) NOT NULL,
  CONSTRAINT sessions_roles_array CHECK (jsonb_typeof(roles) = 'array'),
  CONSTRAINT sessions_expiry_after_creation CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS sessions_subject_created_idx
  ON nexora_core.sessions (subject, created_at DESC);
CREATE INDEX IF NOT EXISTS sessions_family_idx
  ON nexora_core.sessions (family_id);

CREATE TABLE IF NOT EXISTS nexora_core.access_tokens (
  token_hash char(64) PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES nexora_core.sessions(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS access_tokens_session_idx
  ON nexora_core.access_tokens (session_id);

CREATE TABLE IF NOT EXISTS nexora_core.refresh_tokens (
  token_hash char(64) PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES nexora_core.sessions(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  state text NOT NULL CHECK (state IN ('active', 'consumed', 'revoked')),
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS refresh_tokens_session_idx
  ON nexora_core.refresh_tokens (session_id);
CREATE INDEX IF NOT EXISTS refresh_tokens_family_idx
  ON nexora_core.refresh_tokens (family_id);

-- Production grants are intentionally omitted. Provision a dedicated,
-- least-privilege service role after reviewing deployment and backup policy.
