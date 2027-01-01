import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { getVideoRenditionProfile } from "./video-renditions.mjs";
import { renderVideoRendition } from "./video-renderer.mjs";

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

/**
 * Creates independent platform renditions from one immutable master.
 * Runs sequentially to keep CPU, RAM, and disk pressure bounded. A failed
 * target does not prevent the remaining targets from being attempted.
 */
export async function renderVideoRenditionBatch({
  sourcePath,
  targets,
  outputPaths,
  focalPoint = { x: 0.5, y: 0.5 },
  render = renderVideoRendition,
  renderOptions = {},
}) {
  if (typeof sourcePath !== "string" || !sourcePath.trim()) throw new TypeError("source_path_required");
  if (!Array.isArray(targets) || targets.length < 1 || targets.length > 12) {
    throw new TypeError("invalid_targets");
  }
  if (typeof render !== "function") throw new TypeError("invalid_renderer");
  if (!outputPaths || typeof outputPaths !== "object" || Array.isArray(outputPaths)) {
    throw new TypeError("output_paths_required");
  }
  const uniqueTargets = [...new Set(targets)];
  if (uniqueTargets.length !== targets.length) throw new TypeError("duplicate_target");
  const source = resolve(sourcePath);
  const sourceStat = await lstat(source);
  if (!sourceStat.isFile() || sourceStat.isSymbolicLink()) throw new TypeError("source_must_be_regular_file");
  const baselineHash = await sha256File(source);
  const destinations = uniqueTargets.map((target) => {
    if (!getVideoRenditionProfile(target)) throw new TypeError("unsupported_target");
    if (typeof outputPaths[target] !== "string" || !outputPaths[target].trim()) {
      throw new TypeError("output_path_missing");
    }
    return resolve(outputPaths[target]);
  });
  if (destinations.includes(source) || new Set(destinations).size !== destinations.length) {
    throw new TypeError("output_paths_must_be_unique_and_separate");
  }

  const results = [];
  for (let index = 0; index < uniqueTargets.length; index += 1) {
    const profileId = uniqueTargets[index];
    const outputPath = destinations[index];
    if (await sha256File(source) !== baselineHash) {
      results.push({ profileId, status: "failed", error: "source_master_changed" });
      continue;
    }
    try {
      const result = await render({
        sourcePath: source,
        outputPath,
        profileId,
        focalPoint,
        ...renderOptions,
      });
      const currentHash = await sha256File(source);
      if (currentHash !== baselineHash || result.sourceSha256 !== baselineHash) {
        await rm(outputPath, { force: true }).catch(() => {});
        results.push({ profileId, status: "failed", error: "source_master_integrity_check_failed" });
        continue;
      }
      results.push({ profileId, status: "succeeded", result });
    } catch {
      results.push({ profileId, status: "failed", error: "rendition_render_failed" });
    }
  }

  const succeeded = results.filter((item) => item.status === "succeeded").length;
  return Object.freeze({
    status: succeeded === results.length ? "all_succeeded" : succeeded > 0 ? "partially_succeeded" : "all_failed",
    sourceSha256: baselineHash,
    sourceMutation: "forbidden",
    requested: results.length,
    succeeded,
    failed: results.length - succeeded,
    renditions: Object.freeze(results),
  });
}
