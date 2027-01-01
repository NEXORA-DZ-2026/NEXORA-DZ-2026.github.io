-- Durable, idempotent Storage cleanup outbox for NEXORA Core.
-- Apply only to an isolated development database after review.
-- This table queues object paths; it never deletes Storage objects by itself.
CREATE SCHEMA IF NOT EXISTS nexora_core;

CREATE TABLE IF NOT EXISTS nexora_core.storage_cleanup_jobs (
  id uuid PRIMARY KEY,
  idempotency_key char(64) NOT NULL UNIQUE CHECK (idempotency_key ~ '^[a-f0-9]{64}$'),
  bucket text NOT NULL CHECK (bucket IN (
    'nexora-stories', 'public-media', 'music-library',
    'nexora-delivery-files', 'nexora-marketplace-products',
    'nexora-ad-creatives', 'nexora-ad-payment-proofs'
  )),
  object_path text NOT NULL CHECK (
    length(object_path) BETWEEN 1 AND 1024
    AND object_path !~ '(^/|/$|//|(^|/)\.\.?(/|$)|\\)'
  ),
  source_type text NOT NULL CHECK (source_type IN (
    'post', 'story', 'music_track', 'marketplace_product',
    'delivery_order', 'promotion_request'
  )),
  source_id text NOT NULL CHECK (length(source_id) BETWEEN 1 AND 128),
  state text NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'processing', 'completed', 'dead')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 8 CHECK (max_attempts BETWEEN 1 AND 20),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  last_error_code text CHECK (last_error_code IS NULL OR length(last_error_code) <= 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CHECK ((state = 'processing') = (lease_until IS NOT NULL)),
  CHECK ((state = 'completed') = (completed_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS storage_cleanup_claim_idx
  ON nexora_core.storage_cleanup_jobs (available_at, created_at)
  WHERE state IN ('pending', 'processing');
CREATE INDEX IF NOT EXISTS storage_cleanup_source_idx
  ON nexora_core.storage_cleanup_jobs (source_type, source_id);

-- Keep this table private. Provision narrow worker-only grants separately.
