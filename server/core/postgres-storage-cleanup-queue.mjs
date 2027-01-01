import { createHash, randomUUID } from "node:crypto";

const BUCKETS = new Set([
  "nexora-stories", "public-media", "music-library",
  "nexora-delivery-files", "nexora-marketplace-products",
  "nexora-ad-creatives", "nexora-ad-payment-proofs",
]);
const SOURCES = new Set([
  "post", "story", "music_track", "marketplace_product",
  "delivery_order", "promotion_request",
]);

function safeText(value, label, max) {
  if (typeof value !== "string" || !value || value.length > max ||
      value.includes("\0")) throw new TypeError(`Invalid ${label}`);
  return value;
}
function safePath(value) {
  safeText(value, "object path", 1024);
  const parts = value.split("/");
  if (value.startsWith("/") || value.endsWith("/") ||
      parts.some((part) => !part || part === "." || part === ".." ||
        part.includes("\\") || part.includes("\0"))) {
    throw new TypeError("Unsafe Storage object path");
  }
  return value;
}
function idempotencyKey(bucket, objectPath, sourceType, sourceId) {
  return createHash("sha256")
    .update([bucket, objectPath, sourceType, sourceId].join("\n"), "utf8")
    .digest("hex");
}
function positiveInt(value, label, max) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new TypeError(`Invalid ${label}`);
  }
  return value;
}

/**
 * Durable Storage cleanup outbox. The adapter queues and leases jobs only.
 * A separately authorized worker must call Storage remove, then complete/fail.
 * Never pass a service-role key to browser code.
 */
export function createPostgresStorageCleanupQueue(pool, {
  leaseSeconds = 90,
  maxAttempts = 8,
  now = () => new Date(),
} = {}) {
  if (!pool || typeof pool.connect !== "function") {
    throw new TypeError("A pg-compatible pool with connect() is required");
  }
  positiveInt(leaseSeconds, "leaseSeconds", 3600);
  positiveInt(maxAttempts, "maxAttempts", 20);

  async function enqueue({ tx, bucket, objectPath, sourceType, sourceId }) {
    if (!tx || typeof tx.query !== "function") {
      throw new TypeError("A transaction-bound PostgreSQL client is required for enqueue");
    }
    if (!BUCKETS.has(bucket)) throw new TypeError("Unsupported Storage bucket");
    safePath(objectPath);
    if (!SOURCES.has(sourceType)) throw new TypeError("Unsupported cleanup source type");
    safeText(sourceId, "source id", 128);
    const key = idempotencyKey(bucket, objectPath, sourceType, sourceId);
    const result = await tx.query(
      `INSERT INTO nexora_core.storage_cleanup_jobs
        (id, idempotency_key, bucket, object_path, source_type, source_id, max_attempts)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (idempotency_key) DO UPDATE
         SET updated_at = nexora_core.storage_cleanup_jobs.updated_at
       RETURNING id, bucket, object_path, source_type, source_id, state, attempts`,
      [randomUUID(), key, bucket, objectPath, sourceType, sourceId, maxAttempts],
    );
    const row = result.rows?.[0];
    if (!row) throw new Error("Storage cleanup enqueue returned no job");
    return Object.freeze(row);
  }

  async function claim({ limit = 10 } = {}) {
    positiveInt(limit, "claim limit", 100);
    const result = await pool.query(
      `WITH exhausted AS (
         UPDATE nexora_core.storage_cleanup_jobs
            SET state = 'dead', lease_until = NULL,
                last_error_code = COALESCE(last_error_code, 'lease_expired_max_attempts'),
                updated_at = $1
          WHERE state = 'processing' AND lease_until <= $1
            AND attempts >= max_attempts
          RETURNING id
       ), candidates AS (
         SELECT id
           FROM nexora_core.storage_cleanup_jobs
          WHERE attempts < max_attempts
            AND available_at <= $1
            AND (state = 'pending' OR
                 (state = 'processing' AND lease_until <= $1))
          ORDER BY available_at, created_at
          FOR UPDATE SKIP LOCKED
          LIMIT $2
       )
       UPDATE nexora_core.storage_cleanup_jobs j
          SET state = 'processing',
              attempts = j.attempts + 1,
              lease_until = $1 + ($3::integer * interval '1 second'),
              updated_at = $1
         FROM candidates c
        WHERE j.id = c.id
       RETURNING j.id, j.bucket, j.object_path, j.source_type, j.source_id,
                 j.attempts, j.max_attempts, j.lease_until`,
      [now(), limit, leaseSeconds],
    );
    return Object.freeze((result.rows ?? []).map((row) => Object.freeze(row)));
  }

  async function complete(id) {
    safeText(id, "job id", 64);
    const result = await pool.query(
      `UPDATE nexora_core.storage_cleanup_jobs
          SET state = 'completed', lease_until = NULL,
              completed_at = $2, updated_at = $2, last_error_code = NULL
        WHERE id = $1 AND state = 'processing'
       RETURNING id, state`,
      [id, now()],
    );
    if (!result.rows?.length) throw new Error("Cleanup job is not leased by a worker");
    return Object.freeze(result.rows[0]);
  }

  async function fail(id, errorCode) {
    safeText(id, "job id", 64);
    if (typeof errorCode !== "string" || !/^[a-zA-Z0-9_.-]{1,80}$/.test(errorCode)) {
      throw new TypeError("Invalid cleanup error code");
    }
    const result = await pool.query(
      `UPDATE nexora_core.storage_cleanup_jobs
          SET state = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'pending' END,
              available_at = $2 + (LEAST(3600, power(2, LEAST(attempts, 12)))::integer * interval '1 second'),
              lease_until = NULL, last_error_code = $3, updated_at = $2
        WHERE id = $1 AND state = 'processing'
       RETURNING id, state, attempts, available_at`,
      [id, now(), errorCode],
    );
    if (!result.rows?.length) throw new Error("Cleanup job is not leased by a worker");
    return Object.freeze(result.rows[0]);
  }

  return Object.freeze({ enqueue, claim, complete, fail });
}
