import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { renderVideoRenditionBatch } from "../core/video-rendition-batch.mjs";

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "nexora-rendition-batch-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const sourcePath = join(dir, "master.mp4");
  await writeFile(sourcePath, "immutable-master-bytes");
  const outputPaths = {
    tiktok_vertical: join(dir, "tiktok.mp4"),
    youtube_landscape: join(dir, "youtube.mp4"),
    facebook_feed_square: join(dir, "facebook.mp4"),
  };
  const sourceSha256 = createHash("sha256").update(await readFile(sourcePath)).digest("hex");
  return { dir, sourcePath, outputPaths, sourceSha256 };
}

test("batch renders every target sequentially and preserves the source master", async (t) => {
  const f = await fixture(t);
  const calls = [];
  const result = await renderVideoRenditionBatch({
    ...f,
    targets: ["tiktok_vertical", "youtube_landscape", "facebook_feed_square"],
    render: async (args) => {
      calls.push(args.profileId);
      await writeFile(args.outputPath, args.profileId);
      return { profileId: args.profileId, sourceSha256: f.sourceSha256, status: "rendered_and_validated" };
    },
  });
  assert.deepEqual(calls, ["tiktok_vertical", "youtube_landscape", "facebook_feed_square"]);
  assert.equal(result.status, "all_succeeded");
  assert.equal(result.succeeded, 3);
  assert.equal(await readFile(f.sourcePath, "utf8"), "immutable-master-bytes");
});

test("a failed target does not block later independent targets", async (t) => {
  const f = await fixture(t);
  const calls = [];
  const result = await renderVideoRenditionBatch({
    ...f,
    targets: ["tiktok_vertical", "youtube_landscape", "facebook_feed_square"],
    render: async (args) => {
      calls.push(args.profileId);
      if (args.profileId === "youtube_landscape") throw new Error("synthetic failure");
      await writeFile(args.outputPath, args.profileId);
      return { sourceSha256: f.sourceSha256 };
    },
  });
  assert.deepEqual(calls, ["tiktok_vertical", "youtube_landscape", "facebook_feed_square"]);
  assert.equal(result.status, "partially_succeeded");
  assert.equal(result.failed, 1);
  assert.equal(result.renditions[1].error, "rendition_render_failed");
});

test("rejects duplicate targets and aliased output paths before rendering", async (t) => {
  const f = await fixture(t);
  await assert.rejects(() => renderVideoRenditionBatch({
    ...f, targets: ["tiktok_vertical", "tiktok_vertical"], render: async () => assert.fail("must not render"),
  }), /duplicate_target/);
  await assert.rejects(() => renderVideoRenditionBatch({
    ...f,
    targets: ["tiktok_vertical", "youtube_landscape"],
    outputPaths: {
      tiktok_vertical: f.outputPaths.tiktok_vertical,
      youtube_landscape: f.outputPaths.tiktok_vertical,
    },
    render: async () => assert.fail("must not render"),
  }), /output_paths_must_be_unique_and_separate/);
});

test("rejects source mutation and removes the contaminated rendition", async (t) => {
  const f = await fixture(t);
  const result = await renderVideoRenditionBatch({
    ...f,
    targets: ["tiktok_vertical"],
    render: async (args) => {
      await writeFile(args.outputPath, "bad-render");
      await writeFile(f.sourcePath, "mutated-master");
      return { sourceSha256: f.sourceSha256 };
    },
  });
  assert.equal(result.status, "all_failed");
  assert.equal(result.renditions[0].error, "source_master_integrity_check_failed");
  await assert.rejects(() => readFile(f.outputPaths.tiktok_vertical));
});
