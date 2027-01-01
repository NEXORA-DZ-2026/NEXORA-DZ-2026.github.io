import test from "node:test";
import assert from "node:assert/strict";
import {
  createVideoRenditionPlan,
  getVideoRenditionProfile,
  listVideoRenditionProfiles,
} from "../core/video-renditions.mjs";

const source = Object.freeze({
  assetId: "master-video-001",
  sha256: "a".repeat(64),
  width: 1920,
  height: 1080,
  durationSeconds: 42,
});

test("lists supported initial rendition profiles with distinct platform placements", () => {
  const profiles = listVideoRenditionProfiles();
  assert.ok(profiles.length >= 6);
  assert.ok(profiles.some((profile) => profile.id === "tiktok_vertical"));
  assert.ok(profiles.some((profile) => profile.id === "youtube_landscape"));
  assert.ok(profiles.some((profile) => profile.id === "youtube_shorts"));
  assert.ok(profiles.some((profile) => profile.id === "facebook_feed_square"));
  assert.equal(getVideoRenditionProfile("unknown"), null);
});

test("plans multiple platform renditions without mutating the source master", () => {
  const before = structuredClone(source);
  const plan = createVideoRenditionPlan({
    source,
    targets: ["tiktok_vertical", "youtube_landscape", "facebook_feed_square"],
    focalPoint: { x: 0.7, y: 0.45, confidence: 0.95 },
  });

  assert.equal(plan.executionStatus, "planned_not_rendered");
  assert.equal(plan.renditionCount, 3);
  assert.equal(plan.sourceMutation, "forbidden");
  assert.deepEqual(source, before);
  assert.deepEqual(
    plan.renditions.map((item) => item.outputDurationSeconds),
    [42, 42, 42],
  );
  assert.ok(plan.renditions.every((item) => item.sourceSha256 === source.sha256));
  assert.ok(plan.renditions.every((item) => item.requiresRenderWorker));
  assert.ok(plan.renditions.every((item) => item.requiresCreatorReview));
});

test("computes a centered portrait crop from a landscape source", () => {
  const plan = createVideoRenditionPlan({
    source,
    targets: ["tiktok_vertical"],
    focalPoint: { x: 0.5, y: 0.5, confidence: 0.99 },
  });
  const crop = plan.renditions[0].crop;
  assert.equal(crop.height, 1080);
  assert.equal(crop.width, 607.5);
  assert.equal(crop.x, 656.25);
  assert.equal(crop.y, 0);
  assert.equal(crop.reviewRequired, false);
});

test("flags low-confidence automatic framing for creator review", () => {
  const plan = createVideoRenditionPlan({
    source,
    targets: ["facebook_feed_square"],
    focalPoint: { x: 0.9, y: 0.5, confidence: 0.3 },
  });
  assert.equal(plan.renditions[0].crop.reviewRequired, true);
});

test("rejects invalid source hashes, dimensions, and duration", () => {
  assert.throws(() => createVideoRenditionPlan({
    source: { ...source, sha256: "not-a-hash" },
    targets: ["tiktok_vertical"],
  }), /invalid_source_sha256/);
  assert.throws(() => createVideoRenditionPlan({
    source: { ...source, width: 0 },
    targets: ["tiktok_vertical"],
  }), /invalid_source_width/);
  assert.throws(() => createVideoRenditionPlan({
    source: { ...source, durationSeconds: 0 },
    targets: ["tiktok_vertical"],
  }), /invalid_source_duration/);
});

test("rejects duplicate, unsupported, and empty target selections", () => {
  assert.throws(() => createVideoRenditionPlan({ source, targets: [] }), /invalid_targets/);
  assert.throws(() => createVideoRenditionPlan({
    source,
    targets: ["tiktok_vertical", "tiktok_vertical"],
  }), /duplicate_target/);
  assert.throws(() => createVideoRenditionPlan({
    source,
    targets: ["unknown_platform"],
  }), /unsupported_target/);
});

test("rejects malformed focal points and too many targets", () => {
  assert.throws(() => createVideoRenditionPlan({
    source,
    targets: ["tiktok_vertical"],
    focalPoint: { x: Number.NaN },
  }), /invalid_focal_point/);
  assert.throws(() => createVideoRenditionPlan({
    source,
    targets: Array(13).fill("tiktok_vertical"),
  }), /invalid_targets/);
});
