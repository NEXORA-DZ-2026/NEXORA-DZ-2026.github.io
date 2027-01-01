import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderVideoRendition, renderPromotionalVideoRendition } from "../core/video-renderer.mjs";

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", code => {
      if (code === 0) resolve({ stderr });
      else reject(new Error(`${command}_failed_${code}: ${stderr.slice(-4000)}`));
    });
  });
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

test("real FFmpeg smoke: encodes multiple platform renditions and preserves the master", async () => {
  const dir = await mkdtemp(join(tmpdir(), "nexora-real-ffmpeg-"));
  const sourcePath = join(dir, "synthetic-master.mp4");
  const sourceBefore = null;
  try {
    await run("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
      "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=24",
      "-f", "lavfi", "-i", "sine=frequency=880:sample_rate=44100",
      "-t", "2", "-shortest",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
      sourcePath,
    ]);
    const masterBytes = await readFile(sourcePath);
    const masterHash = sha256(masterBytes);
    assert.ok(masterBytes.length > 0);

    const cases = [
      ["tiktok_vertical", "tiktok.mp4", 1080, 1920],
      ["youtube_shorts", "youtube-shorts.mp4", 1080, 1920],
      ["youtube_landscape", "youtube.mp4", 1920, 1080],
      ["facebook_feed_square", "facebook-square.mp4", 1080, 1080],
    ];

    for (const [profileId, filename, width, height] of cases) {
      const outputPath = join(dir, filename);
      const result = await renderVideoRendition({
        sourcePath,
        outputPath,
        profileId,
        focalPoint: { x: 0.5, y: 0.5, confidence: 0.95 },
      });
      assert.equal(result.status, "rendered_and_validated");
      assert.equal(result.width, width);
      assert.equal(result.height, height);
      assert.equal(result.hasAudio, true);
      assert.ok(result.outputBytes > 0);
      assert.match(result.outputSha256, /^[a-f0-9]{64}$/);
      assert.equal(result.sourceSha256, masterHash);
    }

    const brandedPath = join(dir, "tiktok-branded.mp4");
    const branded = await renderPromotionalVideoRendition({
      sourcePath, outputPath: brandedPath, profileId: "tiktok_vertical",
      focalPoint: { x: 0.5, y: 0.5, confidence: 0.95 },
      branding: { logoPath: resolve("icon-192.png"), logoAssetId: "nexora-icon-192", position: "top_left", opacity: 0.82 },
    });
    assert.equal(branded.promotionReady, true);
    assert.equal(branded.brandingApplied, true);
    assert.equal(branded.brandingEmbedded, true);
    assert.equal(branded.logoAssetId, "nexora-icon-192");
    assert.equal(branded.safeAreaChecked, true);
    assert.equal(branded.creatorReviewRequired, true);
    assert.ok(branded.outputBytes > 0);

    await assert.rejects(() => renderPromotionalVideoRendition({
      sourcePath, outputPath: join(dir, "missing-brand.mp4"), profileId: "tiktok_vertical",
    }), /promotion_branding_required/);

    const masterAfter = await readFile(sourcePath);
    assert.equal(sha256(masterAfter), masterHash, "master asset must remain byte-identical");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
