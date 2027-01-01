-- Durable queue for NEXORA-owned video rendition jobs.
-- Apply only to an isolated development database after review.
-- No production database or Storage bucket is changed by this migration file.
CREATE SCHEMA IF NOT EXISTS nexora_core;

CREATE TABLE IF NOT EXISTS nexora_core.video_rendition_jobs (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  client_request_id uuid NOT NULL,
  UNIQUE (owner_id, client_request_id),
  idempotency_key char(64) NOT NULL UNIQUE
    CHECK (idempotency_key ~ '^[a-f0-9]{64}$'),
  source_bucket text NOT NULL
    CHECK (source_bucket IN ('nexora-message-media', 'nexora-stories', 'public-media')),
  source_object_path text NOT NULL
    CHECK (length(source_object_path) BETWEEN 1 AND 1024
      AND source_object_path !~ '(^/|/$|//|(^|/)\.\.?(/|$)|\\)'),
  source_sha256 char(64) NOT NULL
    CHECK (source_sha256 ~ '^[a-f0-9]{64}$'),
  targets jsonb NOT NULL
    CHECK (jsonb_typeof(targets) = 'array'
      AND jsonb_array_length(targets) BETWEEN 1 AND 12),
  focal_x double precision NOT NULL DEFAULT 0.5 CHECK (focal_x BETWEEN 0 AND 1),
  focal_y double precision NOT NULL DEFAULT 0.5 CHECK (focal_y BETWEEN 0 AND 1),
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'processing', 'succeeded', 'partially_succeeded', 'failed', 'dead', 'cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 4 CHECK (max_attempts BETWEEN 1 AND 8),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_until timestamptz,
  result_manifest jsonb,
  last_error_code text CHECK (last_error_code IS NULL OR last_error_code ~ '^[a-zA-Z0-9_.-]{1,80}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CHECK ((state = 'processing') = (lease_token IS NOT NULL AND lease_until IS NOT NULL)),
  CHECK ((state IN ('succeeded', 'partially_succeeded', 'failed', 'dead', 'cancelled')) = (completed_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS video_rendition_claim_idx
  ON nexora_core.video_rendition_jobs (available_at, created_at)
  WHERE state IN ('pending', 'processing');
CREATE INDEX IF NOT EXISTS video_rendition_owner_idx
  ON nexora_core.video_rendition_jobs (owner_id, created_at DESC);

-- Private schema/table: no grants to anon or authenticated. Provision a
-- narrowly scoped backend worker role after review; never expose this queue
-- directly through the browser Data API.
