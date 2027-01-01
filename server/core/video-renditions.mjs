const PROFILES = Object.freeze({
  tiktok_vertical: Object.freeze({
    id: "tiktok_vertical",
    platform: "tiktok",
    placement: "short_video",
    width: 1080,
    height: 1920,
    aspectRatio: 9 / 16,
    fit: "cover",
    audioRequired: true,
  }),
  youtube_landscape: Object.freeze({
    id: "youtube_landscape",
    platform: "youtube",
    placement: "standard_video",
    width: 1920,
    height: 1080,
    aspectRatio: 16 / 9,
    fit: "cover",
    audioRequired: true,
  }),
  youtube_shorts: Object.freeze({
    id: "youtube_shorts",
    platform: "youtube",
    placement: "shorts",
    width: 1080,
    height: 1920,
    aspectRatio: 9 / 16,
    fit: "cover",
    audioRequired: true,
  }),
  facebook_feed_square: Object.freeze({
    id: "facebook_feed_square",
    platform: "facebook",
    placement: "feed",
    width: 1080,
    height: 1080,
    aspectRatio: 1,
    fit: "cover",
    audioRequired: true,
  }),
  facebook_reels: Object.freeze({
    id: "facebook_reels",
    platform: "facebook",
    placement: "reels",
    width: 1080,
    height: 1920,
    aspectRatio: 9 / 16,
    fit: "cover",
    audioRequired: true,
  }),
  instagram_reels: Object.freeze({
    id: "instagram_reels",
    platform: "instagram",
    placement: "reels",
    width: 1080,
    height: 1920,
    aspectRatio: 9 / 16,
    fit: "cover",
    audioRequired: true,
  }),
});

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;

function assert(condition, message) {
  if (!condition) throw new TypeError(message);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function validateSource(source) {
  assert(source && typeof source === "object" && !Array.isArray(source), "source_required");
  assert(typeof source.assetId === "string" && ID_PATTERN.test(source.assetId), "invalid_source_asset_id");
  assert(typeof source.sha256 === "string" && SHA256_PATTERN.test(source.sha256), "invalid_source_sha256");
  assert(Number.isInteger(source.width) && source.width >= 16 && source.width <= 16384, "invalid_source_width");
  assert(Number.isInteger(source.height) && source.height >= 16 && source.height <= 16384, "invalid_source_height");
  assert(Number.isFinite(source.durationSeconds) && source.durationSeconds > 0 && source.durationSeconds <= 4 * 60 * 60, "invalid_source_duration");
  return source;
}

function calculateCrop(sourceWidth, sourceHeight, targetAspectRatio, focalPoint) {
  let width = sourceWidth;
  let height = sourceHeight;
  if (sourceWidth / sourceHeight > targetAspectRatio) {
    width = sourceHeight * targetAspectRatio;
  } else {
    height = sourceWidth / targetAspectRatio;
  }
  const focusX = clamp(focalPoint?.x ?? 0.5, 0, 1);
  const focusY = clamp(focalPoint?.y ?? 0.5, 0, 1);
  const x = clamp(focusX * sourceWidth - width / 2, 0, sourceWidth - width);
  const y = clamp(focusY * sourceHeight - height / 2, 0, sourceHeight - height);
  return Object.freeze({
    x: Number(x.toFixed(3)),
    y: Number(y.toFixed(3)),
    width: Number(width.toFixed(3)),
    height: Number(height.toFixed(3)),
    focalPoint: Object.freeze({ x: focusX, y: focusY }),
    reviewRequired: focalPoint?.confidence !== undefined
      ? !(Number.isFinite(focalPoint.confidence) && focalPoint.confidence >= 0.8)
      : true,
  });
}

export function listVideoRenditionProfiles() {
  return Object.values(PROFILES).map((profile) => ({ ...profile }));
}

export function getVideoRenditionProfile(profileId) {
  const profile = PROFILES[profileId];
  return profile ? { ...profile } : null;
}

/**
 * Creates a deterministic, non-destructive edit plan only.
 * This module does not transcode, upload, publish, or mutate source assets.
 */
export function createVideoRenditionPlan({ source, targets, focalPoint = { x: 0.5, y: 0.5 } }) {
  validateSource(source);
  assert(Array.isArray(targets) && targets.length > 0 && targets.length <= 12, "invalid_targets");
  assert(focalPoint && typeof focalPoint === "object", "invalid_focal_point");
  assert(
    (focalPoint.x === undefined || Number.isFinite(focalPoint.x)) &&
    (focalPoint.y === undefined || Number.isFinite(focalPoint.y)) &&
    (focalPoint.confidence === undefined || Number.isFinite(focalPoint.confidence)),
    "invalid_focal_point",
  );

  const uniqueTargets = [...new Set(targets)];
  assert(uniqueTargets.length === targets.length, "duplicate_target");
  const renditions = uniqueTargets.map((targetId) => {
    const profile = PROFILES[targetId];
    assert(profile, "unsupported_target");
    return Object.freeze({
      renditionId: `${source.assetId}:${profile.id}`,
      sourceAssetId: source.assetId,
      sourceSha256: source.sha256.toLowerCase(),
      profile: { ...profile },
      sourceDurationSeconds: source.durationSeconds,
      outputDurationSeconds: source.durationSeconds,
      durationPolicy: "preserve_source_no_automatic_trim",
      crop: calculateCrop(source.width, source.height, profile.aspectRatio, focalPoint),
      sourceMutation: "forbidden",
      requiresRenderWorker: true,
      requiresCreatorReview: true,
    });
  });

  return Object.freeze({
    planVersion: 1,
    sourceAssetId: source.assetId,
    sourceSha256: source.sha256.toLowerCase(),
    sourceMutation: "forbidden",
    renditionCount: renditions.length,
    renditions: Object.freeze(renditions),
    executionStatus: "planned_not_rendered",
  });
}
