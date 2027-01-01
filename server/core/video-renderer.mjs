import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { access, lstat, rename, rm } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { getVideoRenditionProfile, createVideoRenditionPlan } from "./video-renditions.mjs";
import { verifyPromotionBranding } from "./promotion-branding.mjs";

const MAX_MEDIA_BYTES = 2 * 1024 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 20 * 60 * 1000;

function runProcess(command, args, { signal, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], signal });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (timedOut) return reject(new Error("media_process_timeout"));
      if (code !== 0) return reject(new Error("media_process_failed"));
      resolvePromise({ stdout, stderr });
    });
  });
}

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

async function probeMedia(path, runCommand, ffprobePath, options) {
  const result = await runCommand(ffprobePath, [
    "-v", "error",
    "-show_entries", "format=duration:stream=codec_type,width,height",
    "-of", "json",
    path,
  ], options);
  let metadata;
  try {
    metadata = JSON.parse(result.stdout);
  } catch {
    throw new Error("invalid_media_probe_response");
  }
  const video = metadata.streams?.find((stream) => stream.codec_type === "video");
  const audio = metadata.streams?.some((stream) => stream.codec_type === "audio") ?? false;
  const duration = Number(metadata.format?.duration);
  if (!video || !Number.isInteger(video.width) || !Number.isInteger(video.height) ||
      !Number.isFinite(duration) || duration <= 0) {
    throw new Error("invalid_media_input");
  }
  return { width: video.width, height: video.height, durationSeconds: duration, hasAudio: audio };
}

function evenFloor(value) {
  return Math.max(2, Math.floor(value / 2) * 2);
}

function buildFilter(crop, profile) {
  const width = evenFloor(crop.width);
  const height = evenFloor(crop.height);
  const x = Math.max(0, Math.floor(crop.x));
  const y = Math.max(0, Math.floor(crop.y));
  return `crop=${width}:${height}:${x}:${y},scale=${profile.width}:${profile.height}:flags=lanczos,setsar=1`;
}

/**
 * Renders one MP4 rendition using locally installed FFmpeg/FFprobe.
 * Writes to a new path, validates the result, and never edits the source file.
 * This is a single-worker primitive; queueing, quotas, auth, and object storage
 * are intentionally handled by separate services.
 */
export async function renderVideoRendition({
  sourcePath,
  outputPath,
  profileId,
  focalPoint = { x: 0.5, y: 0.5 },
  ffmpegPath = "ffmpeg",
  ffprobePath = "ffprobe",
  runCommand = runProcess,
  signal,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  branding = null,
}) {
  if (typeof sourcePath !== "string" || typeof outputPath !== "string" ||
      !sourcePath.trim() || !outputPath.trim()) throw new TypeError("source_and_output_paths_required");
  if (typeof runCommand !== "function") throw new TypeError("invalid_command_runner");
  const source = resolve(sourcePath);
  const output = resolve(outputPath);
  if (source === output) throw new TypeError("source_output_must_differ");
  if (extname(output).toLowerCase() !== ".mp4") throw new TypeError("output_must_be_mp4");
  const profile = getVideoRenditionProfile(profileId);
  if (!profile) throw new TypeError("unsupported_target");

  let logoPath = null;
  let logoAssetId = null;
  let brandingPosition = null;
  let brandingOpacity = null;
  if (branding !== null) {
    if (!branding || typeof branding !== "object" || typeof branding.logoPath !== "string" || !branding.logoPath.trim()) {
      throw new TypeError("promotion_logo_path_required");
    }
    logoPath = resolve(branding.logoPath);
    logoAssetId = branding.logoAssetId ?? "nexora-icon-192";
    brandingPosition = branding.position ?? "top_left";
    brandingOpacity = branding.opacity ?? 0.82;
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(logoAssetId)) throw new TypeError("invalid_promotion_logo_asset_id");
    if (!["top_left", "top_right", "bottom_left", "bottom_right"].includes(brandingPosition)) throw new TypeError("invalid_promotion_logo_position");
    if (!Number.isFinite(brandingOpacity) || brandingOpacity < 0.35 || brandingOpacity > 1) throw new TypeError("invalid_promotion_logo_opacity");
    const logoStat = await lstat(logoPath);
    if (!logoStat.isFile() || logoStat.isSymbolicLink() || logoStat.size <= 0 || logoStat.size > 10 * 1024 * 1024) {
      throw new TypeError("promotion_logo_file_invalid");
    }
    if (![".png", ".webp", ".jpg", ".jpeg"].includes(extname(logoPath).toLowerCase())) throw new TypeError("promotion_logo_format_unsupported");
  }

  const sourceStat = await lstat(source);
  if (!sourceStat.isFile() || sourceStat.isSymbolicLink()) throw new TypeError("source_must_be_regular_file");
  if (sourceStat.size <= 0 || sourceStat.size > MAX_MEDIA_BYTES) throw new TypeError("source_file_size_out_of_range");
  await access(dirname(output));
  try {
    await access(output);
    throw new TypeError("output_already_exists");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const options = { signal, timeoutMs };
  const inputProbe = await probeMedia(source, runCommand, ffprobePath, options);
  if (profile.audioRequired && !inputProbe.hasAudio) throw new TypeError("source_audio_required");
  const sourceHash = await sha256File(source);
  const plan = createVideoRenditionPlan({
    source: {
      assetId: `sha256-${sourceHash.slice(0, 32)}`,
      sha256: sourceHash,
      width: inputProbe.width,
      height: inputProbe.height,
      durationSeconds: inputProbe.durationSeconds,
    },
    targets: [profileId],
    focalPoint,
  });
  const rendition = plan.renditions[0];
  const temporaryOutput = `${output}.partial-${randomUUID()}.mp4`;
  let published = false;
  try {
    const ffmpegArgs = ["-hide_banner", "-nostdin", "-y", "-i", source];
    if (branding) {
      ffmpegArgs.push("-i", logoPath);
      const logoWidth = Math.max(48, Math.floor(profile.width * 0.08));
      const marginX = Math.floor(profile.width * 0.05);
      const marginY = Math.floor(profile.height * 0.06);
      const x = brandingPosition.endsWith("left") ? String(marginX) : `main_w-overlay_w-${marginX}`;
      const y = brandingPosition.startsWith("top") ? String(marginY) : `main_h-overlay_h-${marginY}`;
      const filter = `[0:v]${buildFilter(rendition.crop, profile)}[base];[1:v]scale=${logoWidth}:-1,format=rgba,colorchannelmixer=aa=${brandingOpacity}[mark];[base][mark]overlay=${x}:${y}:format=auto[vout]`;
      ffmpegArgs.push("-filter_complex", filter, "-map", "[vout]");
    } else {
      ffmpegArgs.push("-map", "0:v:0", "-vf", buildFilter(rendition.crop, profile));
    }
    ffmpegArgs.push(
      "-map", "0:a:0?",
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "192k",
      "-movflags", "+faststart",
      "-map_metadata", "-1",
      "-metadata", `comment=NEXORA rendition ${profile.id}`,
      temporaryOutput,
    );
    await runCommand(ffmpegPath, ffmpegArgs, options);

    const renderedStat = await lstat(temporaryOutput);
    if (!renderedStat.isFile() || renderedStat.isSymbolicLink() || renderedStat.size <= 0) {
      throw new Error("render_output_missing_or_invalid");
    }
    const outputProbe = await probeMedia(temporaryOutput, runCommand, ffprobePath, options);
    if (outputProbe.width !== profile.width || outputProbe.height !== profile.height) {
      throw new Error("render_dimensions_mismatch");
    }
    if (profile.audioRequired && !outputProbe.hasAudio) throw new Error("render_audio_missing");
    const durationTolerance = Math.max(1, inputProbe.durationSeconds * 0.02);
    if (Math.abs(outputProbe.durationSeconds - inputProbe.durationSeconds) > durationTolerance) {
      throw new Error("render_duration_mismatch");
    }
    await rename(temporaryOutput, output);
    published = true;
    return Object.freeze({
      status: "rendered_and_validated",
      sourceSha256: sourceHash,
      outputSha256: await sha256File(output),
      outputBytes: renderedStat.size,
      profileId,
      width: outputProbe.width,
      height: outputProbe.height,
      durationSeconds: outputProbe.durationSeconds,
      hasAudio: outputProbe.hasAudio,
      outputPath: output,
      sourceMutation: "forbidden",
      cropReviewRequired: rendition.crop.reviewRequired,
      brandingApplied: Boolean(branding),
      brandingEmbedded: Boolean(branding),
      logoAssetId: branding ? logoAssetId : null,
      brandingPosition: branding ? brandingPosition : null,
      safeAreaChecked: Boolean(branding),
      creatorReviewRequired: Boolean(branding),
    });
  } finally {
    if (!published) await rm(temporaryOutput, { force: true }).catch(() => {});
  }
}


/** Promotional exports fail closed unless the NEXORA mark is rendered and verified. */
export async function renderPromotionalVideoRendition(options) {
  if (!options || !options.branding) throw new TypeError("promotion_branding_required");
  const result = await renderVideoRendition(options);
  verifyPromotionBranding(result, options.branding.logoAssetId ?? "nexora-icon-192");
  return Object.freeze({ ...result, promotionReady: true });
}
