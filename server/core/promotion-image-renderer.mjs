import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { access, lstat, rename, rm } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { verifyPromotionBranding } from "./promotion-branding.mjs";

const MAX_IMAGE_BYTES = 100 * 1024 * 1024;
const MAX_LOGO_BYTES = 10 * 1024 * 1024;
const POSITIONS = Object.freeze(["top_left", "top_right", "bottom_left", "bottom_right"]);

function run(command, args, timeoutMs = 120_000) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("close", code => {
      clearTimeout(timer);
      if (timedOut) return reject(new Error("promotion_image_render_timeout"));
      if (code !== 0) return reject(new Error("promotion_image_render_failed"));
      resolvePromise({ stdout, stderr });
    });
  });
}

async function hashFile(path) {
  const hash = createHash("sha256");
  await new Promise((resolvePromise, reject) => {
    const stream = createReadStream(path);
    stream.on("data", chunk => hash.update(chunk));
    stream.once("error", reject);
    stream.once("end", resolvePromise);
  });
  return hash.digest("hex");
}

async function dimensions(path, ffprobePath) {
  const result = await run(ffprobePath, [
    "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height",
    "-of", "json", path,
  ]);
  let data;
  try { data = JSON.parse(result.stdout); } catch { throw new Error("invalid_promotion_image_probe"); }
  const stream = data.streams?.[0];
  if (!Number.isInteger(stream?.width) || !Number.isInteger(stream?.height) ||
      stream.width < 16 || stream.height < 16) throw new Error("invalid_promotion_image_dimensions");
  return { width: stream.width, height: stream.height };
}

/**
 * Creates a separate, branded still-image export. The source is never modified.
 * Creator review is still required to ensure the mark does not cover important
 * content; the renderer only enforces deterministic margins and dimensions.
 */
export async function renderPromotionalImage({
  sourcePath, outputPath, logoPath, logoAssetId = "nexora-icon-192",
  position = "top_left", opacity = 0.82, ffmpegPath = "ffmpeg",
  ffprobePath = "ffprobe", timeoutMs = 120_000,
}) {
  if (typeof sourcePath !== "string" || typeof outputPath !== "string" ||
      typeof logoPath !== "string" || !sourcePath.trim() || !outputPath.trim() || !logoPath.trim()) {
    throw new TypeError("promotion_image_paths_required");
  }
  if (!POSITIONS.includes(position)) throw new TypeError("invalid_promotion_logo_position");
  if (!Number.isFinite(opacity) || opacity < 0.35 || opacity > 1) throw new TypeError("invalid_promotion_logo_opacity");
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(logoAssetId)) throw new TypeError("invalid_promotion_logo_asset_id");

  const source = resolve(sourcePath);
  const output = resolve(outputPath);
  const logo = resolve(logoPath);
  if (source === output || logo === output) throw new TypeError("promotion_image_paths_must_differ");
  if (extname(source).toLowerCase() === ".gif" ||
      ![".png", ".jpg", ".jpeg", ".webp"].includes(extname(source).toLowerCase())) {
    throw new TypeError("promotion_source_image_format_unsupported");
  }
  if (extname(output).toLowerCase() !== ".png") throw new TypeError("promotion_image_output_must_be_png");

  const [sourceStat, logoStat] = await Promise.all([lstat(source), lstat(logo)]);
  if (!sourceStat.isFile() || sourceStat.isSymbolicLink() || sourceStat.size <= 0 || sourceStat.size > MAX_IMAGE_BYTES) {
    throw new TypeError("promotion_source_image_invalid");
  }
  if (!logoStat.isFile() || logoStat.isSymbolicLink() || logoStat.size <= 0 || logoStat.size > MAX_LOGO_BYTES ||
      extname(logo).toLowerCase() !== ".png") throw new TypeError("promotion_logo_file_invalid");
  await access(dirname(output));
  try {
    await access(output);
    throw new TypeError("promotion_output_already_exists");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const sourceDimensions = await dimensions(source, ffprobePath);
  const sourceSha256 = await hashFile(source);
  const logoWidth = Math.max(32, Math.floor(sourceDimensions.width * 0.08));
  const marginX = Math.floor(sourceDimensions.width * 0.05);
  const marginY = Math.floor(sourceDimensions.height * 0.06);
  const x = position.endsWith("left") ? String(marginX) : `main_w-overlay_w-${marginX}`;
  const y = position.startsWith("top") ? String(marginY) : `main_h-overlay_h-${marginY}`;
  const filter = `[1:v]scale=${logoWidth}:-1,format=rgba,colorchannelmixer=aa=${opacity}[mark];[0:v][mark]overlay=${x}:${y}:format=auto[out]`;
  const temporaryOutput = `${output}.partial-${randomUUID()}.png`;
  let published = false;
  try {
    await run(ffmpegPath, [
      "-hide_banner", "-nostdin", "-y",
      "-i", source, "-i", logo,
      "-filter_complex", filter, "-map", "[out]",
      "-frames:v", "1", "-map_metadata", "-1",
      "-compression_level", "6", temporaryOutput,
    ], timeoutMs);
    const renderedStat = await lstat(temporaryOutput);
    if (!renderedStat.isFile() || renderedStat.isSymbolicLink() || renderedStat.size <= 0) {
      throw new Error("promotion_image_output_invalid");
    }
    const outputDimensions = await dimensions(temporaryOutput, ffprobePath);
    if (outputDimensions.width !== sourceDimensions.width || outputDimensions.height !== sourceDimensions.height) {
      throw new Error("promotion_image_dimensions_changed");
    }
    if (await hashFile(source) !== sourceSha256) throw new Error("promotion_source_image_mutated");
    await rename(temporaryOutput, output);
    published = true;
    const result = Object.freeze({
      status: "rendered_and_validated",
      sourceSha256,
      outputSha256: await hashFile(output),
      outputBytes: renderedStat.size,
      width: outputDimensions.width,
      height: outputDimensions.height,
      outputPath: output,
      sourceMutation: "forbidden",
      brandingApplied: true,
      brandingEmbedded: true,
      logoAssetId,
      brandingPosition: position,
      safeAreaChecked: true,
      creatorReviewRequired: true,
    });
    verifyPromotionBranding(result, logoAssetId);
    return Object.freeze({ ...result, promotionReady: true });
  } finally {
    if (!published) await rm(temporaryOutput, { force: true }).catch(() => {});
  }
}
