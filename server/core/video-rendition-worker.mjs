import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderVideoRenditionBatch } from "./video-rendition-batch.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256 = /^[a-f0-9]{64}$/;

async function sha256File(path) {
  const hash = createHash("sha256");
  await new Promise((resolvePromise, reject) => {
    const stream = createReadStream(path);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.once("error", reject);
    stream.once("end", resolvePromise);
  });
  return hash.digest("hex");
}
function assertAdapter(value, methods, label) {
  if (!value || methods.some((method) => typeof value[method] !== "function")) {
    throw new TypeError(`${label} adapter is incomplete`);
  }
}
function safeErrorCode(error) {
  const code = error?.code ?? error?.message ?? "worker_failed";
  return typeof code === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(code)
    ? code
    : "worker_failed";
}

/**
 * One-job worker orchestrator. Storage operations are injected so deployment
 * can supply a private, least-privilege adapter. No HTTP route or credentials
 * are created here. Output bucket must be provisioned privately before use.
 */
export function createVideoRenditionWorker({
  queue,
  storage,
  outputBucket = "nexora-generated-media",
  renderBatch = renderVideoRenditionBatch,
  heartbeatIntervalMs = 30_000,
  workspaceRoot = tmpdir(),
}) {
  assertAdapter(queue, ["claim", "renewLease", "complete", "fail"], "Queue");
  assertAdapter(storage, ["downloadObject", "uploadObject", "removeObjects"], "Storage");
  if (typeof renderBatch !== "function") throw new TypeError("Invalid rendition batch renderer");
  if (typeof outputBucket !== "string" || !/^[a-z0-9-]{3,63}$/.test(outputBucket)) {
    throw new TypeError("Invalid output bucket");
  }
  if (!Number.isSafeInteger(heartbeatIntervalMs) || heartbeatIntervalMs < 100 || heartbeatIntervalMs > 300_000) {
    throw new TypeError("Invalid heartbeat interval");
  }

  async function processNext() {
    const claimed = await queue.claim({ limit: 1 });
    const job = claimed[0];
    if (!job) return Object.freeze({ status: "idle" });
    if (!UUID.test(job.id) || !UUID.test(job.owner_id) || !UUID.test(job.lease_token) ||
        typeof job.source_sha256 !== "string" || !SHA256.test(job.source_sha256) ||
        !Array.isArray(job.targets) || job.targets.length < 1) {
      throw new TypeError("Claimed queue job has invalid shape");
    }

    const workspace = await mkdtemp(join(workspaceRoot, "nexora-video-job-"));
    const sourcePath = join(workspace, "source-master");
    const outputPaths = Object.fromEntries(job.targets.map((target, index) => [
      target, join(workspace, `rendition-${index}.mp4`),
    ]));
    const uploaded = [];
    let leaseLost = false;
    let heartbeatBusy = false;
    const heartbeat = setInterval(async () => {
      if (heartbeatBusy || leaseLost) return;
      heartbeatBusy = true;
      try {
        const renewed = await queue.renewLease({ jobId: job.id, leaseToken: job.lease_token });
        if (!renewed) leaseLost = true;
      } catch {
        leaseLost = true;
      } finally {
        heartbeatBusy = false;
      }
    }, heartbeatIntervalMs);
    heartbeat.unref?.();

    async function assertLease() {
      if (leaseLost) throw new Error("worker_lease_lost");
      const renewed = await queue.renewLease({ jobId: job.id, leaseToken: job.lease_token });
      if (!renewed) {
        leaseLost = true;
        throw new Error("worker_lease_lost");
      }
    }

    try {
      await assertLease();
      await storage.downloadObject({
        bucket: job.source_bucket,
        objectPath: job.source_object_path,
        destinationPath: sourcePath,
      });
      const sourceStat = await lstat(sourcePath);
      if (!sourceStat.isFile() || sourceStat.isSymbolicLink() || sourceStat.size <= 0) {
        throw new Error("source_download_invalid");
      }
      const actualSourceHash = await sha256File(sourcePath);
      if (actualSourceHash !== job.source_sha256) throw new Error("source_hash_mismatch");

      await assertLease();
      const batch = await renderBatch({
        sourcePath,
        targets: job.targets,
        outputPaths,
        focalPoint: { x: Number(job.focal_x ?? 0.5), y: Number(job.focal_y ?? 0.5) },
      });
      if (!batch || !Array.isArray(batch.renditions)) throw new Error("invalid_render_batch_result");

      const failedTargets = [];
      for (const rendition of batch.renditions) {
        if (leaseLost) throw new Error("worker_lease_lost");
        if (rendition.status !== "succeeded" || !rendition.result ||
            rendition.result.status !== "rendered_and_validated" ||
            !SHA256.test(rendition.result.outputSha256 ?? "") ||
            !Number.isSafeInteger(rendition.result.outputBytes) || rendition.result.outputBytes <= 0) {
          failedTargets.push({ profileId: rendition.profileId, error: "rendition_failed" });
          continue;
        }
        await assertLease();
        const objectPath = `${job.owner_id}/video-renditions/${job.id}/${rendition.profileId}.mp4`;
        await storage.uploadObject({
          bucket: outputBucket,
          objectPath,
          sourcePath: outputPaths[rendition.profileId],
          contentType: "video/mp4",
          upsert: false,
        });
        uploaded.push({
          profileId: rendition.profileId,
          bucket: outputBucket,
          objectPath,
          sha256: rendition.result.outputSha256,
          bytes: rendition.result.outputBytes,
          width: rendition.result.width,
          height: rendition.result.height,
          durationSeconds: rendition.result.durationSeconds,
        });
      }

      if (!uploaded.length) throw new Error("rendition_all_targets_failed");
      await assertLease();
      const state = failedTargets.length ? "partially_succeeded" : "succeeded";
      const completed = await queue.complete({
        jobId: job.id,
        leaseToken: job.lease_token,
        state,
        resultManifest: {
          sourceSha256: actualSourceHash,
          outputBucket,
          outputs: uploaded,
          failedTargets,
        },
      });
      return Object.freeze({
        status: state,
        jobId: job.id,
        outputCount: uploaded.length,
        failedCount: failedTargets.length,
        completion: completed,
      });
    } catch (error) {
      if (uploaded.length) {
        await storage.removeObjects({
          bucket: outputBucket,
          objectPaths: uploaded.map((item) => item.objectPath),
        }).catch(() => {});
      }
      if (leaseLost || error?.message === "worker_lease_lost") {
        return Object.freeze({ status: "lease_lost", jobId: job.id });
      }
      try {
        await queue.fail({
          jobId: job.id,
          leaseToken: job.lease_token,
          errorCode: safeErrorCode(error),
        });
      } catch {
        return Object.freeze({ status: "lease_lost", jobId: job.id });
      }
      return Object.freeze({ status: "failed", jobId: job.id, errorCode: safeErrorCode(error) });
    } finally {
      clearInterval(heartbeat);
      await rm(workspace, { recursive: true, force: true }).catch(() => {});
    }
  }

  return Object.freeze({ processNext });
}
