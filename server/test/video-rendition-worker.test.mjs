import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createVideoRenditionWorker } from "../core/video-rendition-worker.mjs";

const ownerId = "123e4567-e89b-42d3-a456-426614174000";
const jobId = "123e4567-e89b-42d3-a456-426614174001";
const leaseToken = "123e4567-e89b-42d3-a456-426614174002";
const sourceBytes = Buffer.from("synthetic source video");
const sourceSha256 = createHash("sha256").update(sourceBytes).digest("hex");

function makeJob() {
  return {
    id: jobId, owner_id: ownerId, lease_token: leaseToken,
    source_bucket: "nexora-message-media",
    source_object_path: `${ownerId}/uploads/source.mp4`,
    source_sha256: sourceSha256,
    targets: ["tiktok_vertical", "youtube_landscape"], focal_x: 0.5, focal_y: 0.5,
  };
}
function fixture({ renew = async () => ({ lease_until: new Date(Date.now() + 60_000) }) } = {}) {
  const calls = { uploads: [], removals: [], failures: [], completions: [], downloads: [] };
  const queue = {
    async claim() { return [makeJob()]; },
    renewLease: renew,
    async complete(value) { calls.completions.push(value); return { id: jobId, state: value.state }; },
    async fail(value) { calls.failures.push(value); return { id: jobId, state: "pending" }; },
  };
  const storage = {
    async downloadObject(args) {
      calls.downloads.push(args);
      await writeFile(args.destinationPath, sourceBytes);
    },
    async uploadObject(args) { calls.uploads.push(args); },
    async removeObjects(args) { calls.removals.push(args); },
  };
  const renderBatch = async ({ sourcePath, outputPaths, targets }) => {
    assert.deepEqual(await readFile(sourcePath), sourceBytes);
    const renditions = [];
    for (const [index, profileId] of targets.entries()) {
      await writeFile(outputPaths[profileId], `render-${profileId}`);
      renditions.push({
        profileId, status: "succeeded",
        result: {
          status: "rendered_and_validated", outputSha256: String(index + 1).repeat(64),
          outputBytes: 100 + index, width: profileId === "youtube_landscape" ? 1920 : 1080,
          height: profileId === "youtube_landscape" ? 1080 : 1920, durationSeconds: 12,
        },
      });
    }
    return { status: "all_succeeded", renditions };
  };
  return { calls, queue, storage, renderBatch };
}

test("downloads, verifies, renders and uploads private renditions before completing the job", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "nexora-worker-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const f = fixture();
  const worker = createVideoRenditionWorker({ ...f, workspaceRoot: root, heartbeatIntervalMs: 10_000 });
  const result = await worker.processNext();
  assert.equal(result.status, "succeeded");
  assert.equal(result.outputCount, 2);
  assert.equal(f.calls.uploads.length, 2);
  assert.ok(f.calls.uploads.every((item) => item.bucket === "nexora-generated-media" && item.upsert === false));
  assert.ok(f.calls.uploads.every((item) => item.objectPath.startsWith(`${ownerId}/video-renditions/`)));
  assert.equal(f.calls.completions[0].state, "succeeded");
  assert.equal(f.calls.completions[0].resultManifest.sourceSha256, sourceSha256);
  assert.equal(f.calls.failures.length, 0);
});

test("fails closed when downloaded source bytes do not match the queued hash", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "nexora-worker-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const f = fixture();
  f.storage.downloadObject = async ({ destinationPath }) => writeFile(destinationPath, "tampered source");
  const worker = createVideoRenditionWorker({
    ...f, workspaceRoot: root, heartbeatIntervalMs: 10_000,
    renderBatch: async () => assert.fail("must not render tampered source"),
  });
  const result = await worker.processNext();
  assert.equal(result.status, "failed");
  assert.equal(result.errorCode, "source_hash_mismatch");
  assert.equal(f.calls.failures.length, 1);
  assert.equal(f.calls.completions.length, 0);
});

test("does not publish renditions after the worker lease is lost", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "nexora-worker-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  let renewals = 0;
  const f = fixture({ renew: async () => {
    renewals += 1;
    return renewals === 1 ? { lease_until: new Date(Date.now() + 60_000) } : null;
  } });
  const worker = createVideoRenditionWorker({ ...f, workspaceRoot: root, heartbeatIntervalMs: 100 });
  const result = await worker.processNext();
  assert.equal(result.status, "lease_lost");
  assert.equal(f.calls.uploads.length, 0);
  assert.equal(f.calls.completions.length, 0);
});

test("continues after one upload fails and records a partial result", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "nexora-worker-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const f = fixture();
  f.storage.uploadObject = async (args) => {
    if (args.objectPath.includes("tiktok_vertical")) throw new Error("storage unavailable");
    f.calls.uploads.push(args);
  };
  const worker = createVideoRenditionWorker({ ...f, workspaceRoot: root, heartbeatIntervalMs: 10_000 });
  const result = await worker.processNext();
  assert.equal(result.status, "partially_succeeded");
  assert.equal(result.outputCount, 1);
  assert.equal(f.calls.completions[0].resultManifest.failedTargets[0].error, "output_upload_failed");
});

test("removes uploaded partial outputs if durable completion is rejected", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "nexora-worker-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const f = fixture();
  f.queue.complete = async () => { throw new Error("stale lease"); };
  f.queue.fail = async () => { throw new Error("stale lease"); };
  const worker = createVideoRenditionWorker({ ...f, workspaceRoot: root, heartbeatIntervalMs: 10_000 });
  const result = await worker.processNext();
  assert.equal(result.status, "lease_lost");
  assert.equal(f.calls.removals.length, 1);
  assert.equal(f.calls.removals[0].objectPaths.length, 2);
});

test("returns idle when no work exists and validates required adapters", async () => {
  const f = fixture();
  f.queue.claim = async () => [];
  const worker = createVideoRenditionWorker({ ...f, heartbeatIntervalMs: 100 });
  assert.deepEqual(await worker.processNext(), { status: "idle" });
  assert.throws(() => createVideoRenditionWorker({ queue: {}, storage: {} }), /Queue adapter/);
});
