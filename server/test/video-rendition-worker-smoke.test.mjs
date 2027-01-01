import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createVideoRenditionWorker } from "../core/video-rendition-worker.mjs";

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", (code) => code === 0
      ? resolve()
      : reject(new Error(`${command}_failed_${code}: ${stderr.slice(-3000)}`)));
  });
}
function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

test("real FFmpeg worker: downloads, renders, uploads and commits independent renditions", async () => {
  const dir = await mkdtemp(join(tmpdir(), "nexora-worker-ffmpeg-"));
  const sourcePath = join(dir, "source-master.mp4");
  const ownerId = "123e4567-e89b-42d3-a456-426614174000";
  const jobId = "123e4567-e89b-42d3-a456-426614174001";
  const leaseToken = "123e4567-e89b-42d3-a456-426614174002";
  const sourceObjectPath = `${ownerId}/uploads/worker-smoke.mp4`;
  const uploaded = new Map();
  let completion;
  let failure;
  try {
    await run("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
      "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=24",
      "-f", "lavfi", "-i", "sine=frequency=660:sample_rate=44100",
      "-t", "1.5", "-shortest",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
      sourcePath,
    ]);
    const sourceBytes = await readFile(sourcePath);
    const sourceSha256 = sha256(sourceBytes);
    const queue = {
      async claim() {
        return [{
          id: jobId, owner_id: ownerId, lease_token: leaseToken,
          source_bucket: "nexora-message-media",
          source_object_path: sourceObjectPath,
          source_sha256: sourceSha256,
          targets: ["tiktok_vertical", "youtube_landscape"],
          focal_x: 0.5, focal_y: 0.5,
        }];
      },
      async renewLease() { return { lease_until: new Date(Date.now() + 60_000) }; },
      async complete(args) { completion = args; return { id: jobId, state: args.state }; },
      async fail(args) { failure = args; return { id: jobId, state: "pending" }; },
    };
    const storage = {
      async downloadObject({ destinationPath }) {
        await copyFile(sourcePath, destinationPath);
      },
      async uploadObject({ objectPath, sourcePath: renderedPath, contentType, upsert }) {
        assert.equal(contentType, "video/mp4");
        assert.equal(upsert, false);
        const bytes = await readFile(renderedPath);
        assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
        uploaded.set(objectPath, bytes);
      },
      async removeObjects({ objectPaths }) {
        for (const objectPath of objectPaths) uploaded.delete(objectPath);
      },
    };
    const worker = createVideoRenditionWorker({
      queue, storage, workspaceRoot: dir, heartbeatIntervalMs: 10_000,
    });
    const result = await worker.processNext();
    assert.equal(result.status, "succeeded");
    assert.equal(result.outputCount, 2);
    assert.equal(uploaded.size, 2);
    assert.equal(completion.state, "succeeded");
    assert.equal(completion.resultManifest.sourceSha256, sourceSha256);
    assert.equal(completion.resultManifest.outputs.length, 2);
    assert.equal(failure, undefined);
    assert.equal(sha256(await readFile(sourcePath)), sourceSha256, "source master remains unchanged");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
