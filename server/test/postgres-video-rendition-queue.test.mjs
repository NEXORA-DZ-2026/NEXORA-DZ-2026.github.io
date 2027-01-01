import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresVideoRenditionQueue } from "../core/postgres-video-rendition-queue.mjs";

const ownerId = "123e4567-e89b-42d3-a456-426614174000";
const requestId = "123e4567-e89b-42d3-a456-426614174001";
const jobId = "123e4567-e89b-42d3-a456-426614174002";
const leaseToken = "123e4567-e89b-42d3-a456-426614174003";
const sourceSha256 = "a".repeat(64);

function fakePool() {
  const calls = [];
  const rows = [];
  return {
    calls, rows,
    async connect() {
      return {
        query: async (sql, values) => {
          calls.push({ sql, values });
          if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
          if (sql.includes("WITH exhausted")) return { rows: [] };
          if (sql.includes("INSERT INTO nexora_core.video_rendition_jobs")) {
            return { rows: [{ id: jobId, owner_id: ownerId, client_request_id: requestId, state: "pending", targets: JSON.parse(values[7]), attempts: 0 }] };
          }
          throw new Error("Unexpected transaction SQL");
        },
        release() {},
      };
    },
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.includes("WITH exhausted")) return { rows: rows.splice(0) };
      if (sql.includes("SET lease_until =")) return { rows: [{ id: values[0], lease_until: new Date(values[2].getTime() + values[3] * 1000) }] };
      if (sql.startsWith("SELECT id, state, targets")) return { rows: [{ id: values[0], state: "processing", targets: ["tiktok_vertical"], attempts: 1 }] };
      if (sql.includes("SET state = $3")) return { rows: [{ id: values[0], state: values[2], completed_at: values[4] }] };
      if (sql.includes("SET state = CASE")) return { rows: [{ id: values[0], state: "pending", attempts: 1, available_at: values[2] }] };
      if (sql.includes("SET state = 'cancelled'")) return { rows: [{ id: values[0], state: "cancelled" }] };
      throw new Error("Unexpected SQL");
    },
  };
}

const enqueueArgs = () => ({
  ownerId, clientRequestId: requestId, sourceBucket: "nexora-message-media",
  sourceObjectPath: `${ownerId}/uploads/master.mp4`, sourceSha256,
  targets: ["tiktok_vertical", "youtube_landscape"],
});

test("enqueues owner-scoped jobs idempotently inside a transaction", async () => {
  const pool = fakePool();
  const queue = createPostgresVideoRenditionQueue(pool);
  const one = await queue.enqueue(enqueueArgs());
  const two = await queue.enqueue(enqueueArgs());
  assert.equal(one.id, two.id);
  assert.equal(pool.calls.filter((call) => call.sql.includes("INSERT INTO")).length, 2);
  assert.ok(pool.calls.some((call) => call.sql === "BEGIN"));
  assert.match(pool.calls.find((call) => call.sql.includes("INSERT INTO")).sql, /ON CONFLICT \(idempotency_key\)/);
});

test("rejects invalid UUIDs, foreign paths, unknown buckets, hashes and duplicate targets", async () => {
  const queue = createPostgresVideoRenditionQueue(fakePool());
  await assert.rejects(() => queue.enqueue({ ...enqueueArgs(), ownerId: "not-a-uuid" }), /ownerId/);
  await assert.rejects(() => queue.enqueue({ ...enqueueArgs(), sourceObjectPath: "another-user/master.mp4" }), /owner-scoped/);
  await assert.rejects(() => queue.enqueue({ ...enqueueArgs(), sourceBucket: "public" }), /Unsupported source bucket/);
  await assert.rejects(() => queue.enqueue({ ...enqueueArgs(), sourceSha256: "bad" }), /SHA-256/);
  await assert.rejects(() => queue.enqueue({ ...enqueueArgs(), targets: ["tiktok_vertical", "tiktok_vertical"] }), /targets/);
  await assert.rejects(() => queue.enqueue({ ...enqueueArgs(), focalPoint: { x: 2, y: 0.5 } }), /focal point/);
});

test("claims a bounded lease with SKIP LOCKED and a lease token", async () => {
  const pool = fakePool();
  const queue = createPostgresVideoRenditionQueue(pool, { leaseSeconds: 120 });
  assert.deepEqual(await queue.claim({ limit: 2 }), []);
  const call = pool.calls.find((entry) => entry.sql.includes("WITH exhausted"));
  assert.match(call.sql, /FOR UPDATE SKIP LOCKED/);
  assert.match(call.sql, /gen_random_uuid\(\)/);
  assert.equal(call.values[1], 2);
  assert.equal(call.values[2], 120);
});

test("requires the current lease token to complete or retry a job", async () => {
  const pool = fakePool();
  const queue = createPostgresVideoRenditionQueue(pool);
  const complete = await queue.complete({ jobId, leaseToken, state: "succeeded", resultManifest: { outputs: [] } });
  assert.equal(complete.state, "succeeded");
  const failed = await queue.fail({ jobId, leaseToken, errorCode: "ffmpeg_timeout" });
  assert.equal(failed.state, "pending");
  assert.match(pool.calls.find((entry) => entry.sql.includes("SET state = CASE")).sql, /LEAST\(3600/);
  await assert.rejects(() => queue.fail({ jobId, leaseToken, errorCode: "raw error with token" }), /error code/);
});

test("cancellation is owner-scoped and only applies before a worker claims the job", async () => {
  const pool = fakePool();
  const queue = createPostgresVideoRenditionQueue(pool);
  assert.equal((await queue.cancel({ ownerId, jobId })).state, "cancelled");
  const call = pool.calls.find((entry) => entry.sql.includes("SET state = 'cancelled'"));
  assert.match(call.sql, /owner_id = \$2 AND state = 'pending'/);
  assert.equal(call.values[1], ownerId);
});


test("renews only a live lease and exposes job status only to its owner", async () => {
  const pool = fakePool();
  const queue = createPostgresVideoRenditionQueue(pool, { leaseSeconds: 75 });
  const renewed = await queue.renewLease({ jobId, leaseToken });
  assert.equal(renewed.id, jobId);
  const renewCall = pool.calls.find((entry) => entry.sql.includes("SET lease_until ="));
  assert.match(renewCall.sql, /lease_until > \$3/);
  assert.equal(renewCall.values[3], 75);

  const visible = await queue.getForOwner({ ownerId, jobId });
  assert.equal(visible.id, jobId);
  const statusCall = pool.calls.find((entry) => entry.sql.startsWith("SELECT id, state, targets"));
  assert.match(statusCall.sql, /WHERE id = \$1 AND owner_id = \$2/);
  assert.equal(statusCall.values[0], jobId);
  assert.equal(statusCall.values[1], ownerId);
});

test("rejects invalid worker limits and lease durations", async () => {
  assert.throws(() => createPostgresVideoRenditionQueue(fakePool(), { leaseSeconds: 0 }), /leaseSeconds/);
  await assert.rejects(() => createPostgresVideoRenditionQueue(fakePool()).claim({ limit: 9 }), /claim limit/);
});
