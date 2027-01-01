import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPostgresVideoRenditionQueue } from "../core/postgres-video-rendition-queue.mjs";

const databaseUrl = process.env.NEXORA_TEST_DATABASE_URL;
const ownerId = "123e4567-e89b-42d3-a456-426614174000";
const requestA = "123e4567-e89b-42d3-a456-426614174001";
const requestB = "123e4567-e89b-42d3-a456-426614174002";
const requestC = "123e4567-e89b-42d3-a456-426614174003";
const sourceSha256 = "a".repeat(64);

test("real PostgreSQL: durable rendition enqueue, idempotency, leases, completion and owner cancellation", {
  skip: !databaseUrl ? "Set NEXORA_TEST_DATABASE_URL to a dedicated disposable nexora_test database" : false,
}, async () => {
  const parsed = new URL(databaseUrl);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(parsed.hostname),
    "Refusing to run queue integration against a non-local PostgreSQL host");
  assert.equal(decodeURIComponent(parsed.pathname.slice(1)), "nexora_test",
    "Refusing to run queue integration outside the disposable nexora_test database");

  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: databaseUrl, max: 4 });
  try {
    const identity = await pool.query("SELECT current_database() AS name");
    assert.equal(identity.rows?.[0]?.name, "nexora_test");
    const migration = await readFile(new URL("../migrations/004_video_rendition_jobs.sql", import.meta.url), "utf8");
    await pool.query(migration);
    await pool.query("DELETE FROM nexora_core.video_rendition_jobs WHERE owner_id = $1", [ownerId]);

    const queue = createPostgresVideoRenditionQueue(pool, { leaseSeconds: 60 });
    const makeJob = (clientRequestId, path) => ({
      ownerId,
      clientRequestId,
      sourceBucket: "nexora-message-media",
      sourceObjectPath: `${ownerId}/uploads/${path}`,
      sourceSha256,
      targets: ["tiktok_vertical", "youtube_landscape"],
      focalPoint: { x: 0.4, y: 0.5 },
    });

    const first = await queue.enqueue(makeJob(requestA, "master-a.mp4"));
    const duplicate = await queue.enqueue(makeJob(requestA, "master-a.mp4"));
    assert.equal(first.id, duplicate.id, "same client request must return the same durable job");

    await assert.rejects(
      () => queue.enqueue(makeJob(requestA, "different-master.mp4")),
      /duplicate key|unique constraint/i,
      "reusing a client request ID with different input must fail",
    );

    const second = await queue.enqueue(makeJob(requestB, "master-b.mp4"));
    const third = await queue.enqueue(makeJob(requestC, "master-c.mp4"));
    const claimed = await queue.claim({ limit: 2 });
    assert.equal(claimed.length, 2);
    assert.ok(claimed.every((job) => job.lease_token && job.lease_until));
    assert.ok(claimed.some((job) => job.id === first.id));
    assert.ok(claimed.some((job) => job.id === second.id));
    const ownerVisible = await queue.getForOwner({ ownerId, jobId: first.id });
    assert.equal(ownerVisible.id, first.id);
    assert.equal(await queue.getForOwner({
      ownerId: "123e4567-e89b-42d3-a456-426614174005",
      jobId: first.id,
    }), null, "another owner cannot inspect this job");
    const heartbeat = await queue.renewLease({
      jobId: claimed[0].id,
      leaseToken: claimed[0].lease_token,
    });
    assert.ok(heartbeat?.lease_until);

    const completedJob = claimed.find((job) => job.id === first.id);
    const staleJob = claimed.find((job) => job.id === second.id);
    const completion = await queue.complete({
      jobId: completedJob.id,
      leaseToken: completedJob.lease_token,
      state: "succeeded",
      resultManifest: { renditionCount: 2, outputs: [] },
    });
    assert.equal(completion.state, "succeeded");

    const replacementLease = "123e4567-e89b-42d3-a456-426614174004";
    await pool.query(
      "UPDATE nexora_core.video_rendition_jobs SET lease_token = $2 WHERE id = $1",
      [staleJob.id, replacementLease],
    );
    await assert.rejects(
      () => queue.complete({
        jobId: staleJob.id,
        leaseToken: staleJob.lease_token,
        state: "succeeded",
        resultManifest: { outputs: [] },
      }),
      /stale|not owned/,
      "a worker with an expired/replaced lease must not complete the job",
    );

    const cancelled = await queue.cancel({ ownerId, jobId: third.id });
    assert.equal(cancelled.state, "cancelled");
    assert.equal(await queue.cancel({
      ownerId: "123e4567-e89b-42d3-a456-426614174005",
      jobId: third.id,
    }), null, "another owner cannot cancel this job");

    const states = await pool.query(
      "SELECT id, state FROM nexora_core.video_rendition_jobs WHERE owner_id = $1 ORDER BY id",
      [ownerId],
    );
    assert.equal(states.rows.filter((row) => row.state === "succeeded").length, 1);
    assert.equal(states.rows.filter((row) => row.state === "processing").length, 1);
    assert.equal(states.rows.filter((row) => row.state === "cancelled").length, 1);
  } finally {
    await pool.query("DELETE FROM nexora_core.video_rendition_jobs WHERE owner_id = $1", [ownerId]).catch(() => {});
    await pool.end();
  }
});
