import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { renderPromotionalImage } from "../core/promotion-image-renderer.mjs";

function run(command, args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", code => code === 0
      ? resolvePromise()
      : reject(new Error(`${command}_failed_${code}: ${stderr.slice(-3000)}`)));
  });
}
function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }

test("real FFmpeg promotional image render embeds NEXORA mark and preserves source", async () => {
  const dir = await mkdtemp(join(tmpdir(), "nexora-promo-image-"));
  const sourcePath = join(dir, "source.png");
  const outputPath = join(dir, "branded.png");
  try {
    await run("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
      "-f", "lavfi", "-i", "testsrc2=size=640x480:rate=1",
      "-frames:v", "1", sourcePath,
    ]);
    const sourceBefore = await readFile(sourcePath);
    const result = await renderPromotionalImage({
      sourcePath, outputPath, logoPath: resolve("icon-192.png"),
      logoAssetId: "nexora-icon-192", position: "top_left",
    });
    assert.equal(result.promotionReady, true);
    assert.equal(result.brandingEmbedded, true);
    assert.equal(result.brandingApplied, true);
    assert.equal(result.safeAreaChecked, true);
    assert.equal(result.creatorReviewRequired, true);
    assert.equal(result.width, 640);
    assert.equal(result.height, 480);
    assert.ok(result.outputBytes > 0);
    assert.match(result.outputSha256, /^[a-f0-9]{64}$/);
    assert.equal(sha256(await readFile(sourcePath)), sha256(sourceBefore));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
