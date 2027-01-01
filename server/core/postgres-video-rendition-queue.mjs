import { createHash, randomUUID } from "node:crypto";

const SOURCE_BUCKETS = new Set([
  "nexora-message-media", "nexora-stories", "public-media",
]);
const TARGETS = new Set([
  "tiktok_vertical", "youtube_landscape", "youtube_shorts",
  "facebook_feed_square", "facebook_reels", "instagram_reels",
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[a-f0-9]{64}$/;

function assertUuid(value, label) {
  if (typeof value !== "string" || !UUID.test(value)) throw new TypeError(`Invalid ${label}`);
}
function assertPath(value, label, ownerId) {
  if (typeof value !== "string" || !value || value.length > 1024 ||
      value.startsWith("/") || value.endsWith("/") ||
      value.split("/").some((part) => !part || part === "." || part === ".." || part.includes("\\")) ||
      !value.startsWith(`${ownerId}/`)) {
    throw new TypeError(`Invalid or non-owner-scoped ${label}`);
  }
}
function assertSha(value) {
  if (typeof value !== "string" || !SHA256.test(value)) throw new TypeError("Invalid source SHA-256");
}
function assertTargets(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12 ||
      new Set(value).size !== value.length ||
      value.some((target) => !TARGETS.has(target))) {
    throw new TypeError("Invalid rendition targets");
  }
}
function assertSafeErrorCode(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_.-]{1,80}$/.test(value)) {
    throw new TypeError("Invalid error code");
  }
}
function hashRequest({ ownerId, clientRequestId, sourceBucket, sourceObjectPath, sourceSha256, targets, focalX, focalY }) {
  return createHash("sha256").update(JSON.stringify({
    ownerId, clientRequestId, sourceBucket, sourceObjectPath,
    sourceSha256, targets: [...targets].sort(), focalX, focalY,
  })).digest("hex");
}
function positiveInt(value, label, max) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new TypeError(`Invalid ${label}`);
  return value;
}

/**
 * Backend-only PostgreSQL outbox. Claim returns a random lease token;
 * complete/fail require that token so stale workers cannot overwrite a newer
 * attempt. This adapter never downloads, renders, or publishes media itself.
 */
export function createPostgresVideoRenditionQueue(pool, {
  leaseSeconds = 300,
  maxAttempts = 4,
  now = () => new Date(),
} = {}) {
  if (!pool || typeof pool.connect !== "function" || typeof pool.query !== "function") {
    throw new TypeError("A pg-compatible pool is required");
  }
  positiveInt(leaseSeconds, "leaseSeconds", 3600);
  positiveInt(maxAttempts, "maxAttempts", 8);

  async function transaction(callback) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const value = await callback(client);
      await client.query("COMMIT");
      return value;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original */ }
      throw error;
    } finally {
      client.release();
    }
  }

  async function enqueue({
    ownerId, clientRequestId, sourceBucket, sourceObjectPath,
    sourceSha256, targets, focalPoint = { x: 0.5, y: 0.5 },
  }) {
    assertUuid(ownerId, "ownerId");
    assertUuid(clientRequestId, "clientRequestId");
    if (!SOURCE_BUCKETS.has(sourceBucket)) throw new TypeError("Unsupported source bucket");
    assertPath(sourceObjectPath, "source object path", ownerId);
    assertSha(sourceSha256);
    assertTargets(targets);
    const focalX = focalPoint?.x ?? 0.5;
    const focalY = focalPoint?.y ?? 0.5;
    if (!Number.isFinite(focalX) || focalX < 0 || focalX > 1 ||
        !Number.isFinite(focalY) || focalY < 0 || focalY > 1) {
      throw new TypeError("Invalid focal point");
    }
    const key = hashRequest({
      ownerId, clientRequestId, sourceBucket, sourceObjectPath,
      sourceSha256, targets, focalX, focalY,
    });
    return transaction(async (client) => {
      const result = await client.query(
        `INSERT INTO nexora_core.video_rendition_jobs
          (id, owner_id, client_request_id, idempotency_key, source_bucket,
           source_object_path, source_sha256, targets, focal_x, focal_y, max_attempts)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)
         ON CONFLICT (idempotency_key) DO UPDATE
           SET updated_at = nexora_core.video_rendition_jobs.updated_at
         RETURNING id, owner_id, client_request_id, state, targets, attempts, created_at`,
        [randomUUID(), ownerId, clientRequestId, key, sourceBucket,
          sourceObjectPath, sourceSha256, JSON.stringify(targets), focalX, focalY, maxAttempts],
      );
      if (!result.rows?.[0]) throw new Error("Video job enqueue returned no row");
      return Object.freeze(result.rows[0]);
    });
  }

  async function claim({ limit = 1 } = {}) {
    positiveInt(limit, "claim limit", 8);
    const timestamp = now();
    return transaction(async (client) => {
      const result = await client.query(
        `WITH exhausted AS (
           UPDATE nexora_core.video_rendition_jobs
              SET state = 'dead', lease_token = NULL, lease_until = NULL,
                  completed_at = $1, updated_at = $1,
                  last_error_code = COALESCE(last_error_code, 'lease_expired_max_attempts')
            WHERE state = 'processing' AND lease_until <= $1 AND attempts >= max_attempts
            RETURNING id
         ), candidates AS (
           SELECT id FROM nexora_core.video_rendition_jobs
            WHERE attempts < max_attempts AND available_at <= $1
              AND (state = 'pending' OR (state = 'processing' AND lease_until <= $1))
            ORDER BY available_at, created_at
            FOR UPDATE SKIP LOCKED LIMIT $2
         )
         UPDATE nexora_core.video_rendition_jobs j
            SET state = 'processing', attempts = j.attempts + 1,
                lease_token = gen_random_uuid(),
                lease_until = $1 + ($3::integer * interval '1 second'),
                updated_at = $1
           FROM candidates c WHERE j.id = c.id
         RETURNING j.id, j.owner_id, j.source_bucket, j.source_object_path,
                   j.source_sha256, j.targets, j.focal_x, j.focal_y,
                   j.attempts, j.max_attempts, j.lease_token, j.lease_until`,
        [timestamp, limit, leaseSeconds],
      );
      return Object.freeze((result.rows ?? []).map((row) => Object.freeze(row)));
    });
  }

  async function complete({ jobId, leaseToken, resultManifest, state }) {
    assertUuid(jobId, "jobId");
    assertUuid(leaseToken, "leaseToken");
    if (!["succeeded", "partially_succeeded"].includes(state)) throw new TypeError("Invalid completion state");
    if (!resultManifest || typeof resultManifest !== "object" || Array.isArray(resultManifest)) {
      throw new TypeError("Invalid result manifest");
    }
    const result = await pool.query(
      `UPDATE nexora_core.video_rendition_jobs
          SET state = $3, result_manifest = $4::jsonb, lease_token = NULL,
              lease_until = NULL, completed_at = $5, updated_at = $5,
              last_error_code = NULL
        WHERE id = $1 AND lease_token = $2 AND state = 'processing' AND lease_until > $5
       RETURNING id, state, completed_at`,
      [jobId, leaseToken, state, JSON.stringify(resultManifest), now()],
    );
    if (!result.rows?.[0]) throw new Error("Video job lease is stale or not owned by this worker");
    return Object.freeze(result.rows[0]);
  }

  async function fail({ jobId, leaseToken, errorCode }) {
    assertUuid(jobId, "jobId");
    assertUuid(leaseToken, "leaseToken");
    assertSafeErrorCode(errorCode);
    const result = await pool.query(
      `UPDATE nexora_core.video_rendition_jobs
          SET state = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'pending' END,
              available_at = $3 + (LEAST(3600, power(2, LEAST(attempts, 12)))::integer * interval '1 second'),
              lease_token = NULL, lease_until = NULL, last_error_code = $4,
              completed_at = CASE WHEN attempts >= max_attempts THEN $3 ELSE NULL END,
              updated_at = $3
        WHERE id = $1 AND lease_token = $2 AND state = 'processing' AND lease_until > $3
       RETURNING id, state, attempts, available_at`,
      [jobId, leaseToken, now(), errorCode],
    );
    if (!result.rows?.[0]) throw new Error("Video job lease is stale or not owned by this worker");
    return Object.freeze(result.rows[0]);
  }


  async function renewLease({ jobId, leaseToken }) {
    assertUuid(jobId, "jobId");
    assertUuid(leaseToken, "leaseToken");
    const timestamp = now();
    const result = await pool.query(
      `UPDATE nexora_core.video_rendition_jobs
          SET lease_until = $3 + ($4::integer * interval '1 second'), updated_at = $3
        WHERE id = $1 AND lease_token = $2 AND state = 'processing' AND lease_until > $3
       RETURNING id, lease_until`,
      [jobId, leaseToken, timestamp, leaseSeconds],
    );
    return result.rows?.[0] ? Object.freeze(result.rows[0]) : null;
  }

  async function getForOwner({ ownerId, jobId }) {
    assertUuid(ownerId, "ownerId");
    assertUuid(jobId, "jobId");
    const result = await pool.query(
      `SELECT id, state, targets, attempts, max_attempts, available_at,
              created_at, completed_at, result_manifest, last_error_code
         FROM nexora_core.video_rendition_jobs
        WHERE id = $1 AND owner_id = $2`,
      [jobId, ownerId],
    );
    return result.rows?.[0] ? Object.freeze(result.rows[0]) : null;
  }

  async function cancel({ ownerId, jobId }) {
    assertUuid(ownerId, "ownerId");
    assertUuid(jobId, "jobId");
    const result = await pool.query(
      `UPDATE nexora_core.video_rendition_jobs
          SET state = 'cancelled', lease_token = NULL, lease_until = NULL,
              completed_at = $3, updated_at = $3
        WHERE id = $1 AND owner_id = $2 AND state = 'pending'
       RETURNING id, state`,
      [jobId, ownerId, now()],
    );
    return result.rows?.[0] ? Object.freeze(result.rows[0]) : null;
  }

  return Object.freeze({ enqueue, claim, renewLease, complete, fail, getForOwner, cancel });
}
