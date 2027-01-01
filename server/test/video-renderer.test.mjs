import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderVideoRendition } from "../core/video-renderer.mjs";

async function fixture(run) {
  const dir = await mkdtemp(join(tmpdir(), "nexora-video-render-"));
  const sourcePath = join(dir, "master.mov");
  const outputPath = join(dir, "tiktok.mp4");
  await writeFile(sourcePath, Buffer.from("synthetic-source-video-bytes"));
  const calls = [];
  const runCommand = async (command, args) => {
    calls.push({ command, args });
    if (command === "ffprobe-test") {
      const path = args.at(-1);
      const isOutput = path.includes(".partial-");
      return { stdout: JSON.stringify({
        format: { duration: "12.5" },
        streams: [
          { codec_type: "video", width: isOutput ? 1080 : 1920, height: isOutput ? 1920 : 1080 },
          { codec_type: "audio" },
        ],
      }) };
    }
    if (command === "ffmpeg-test") {
      await writeFile(args.at(-1), Buffer.from("synthetic-rendered-video-bytes"));
      return { stdout: "", stderr: "" };
    }
    throw new Error("unexpected_command");
  };
  try {
    await run({ dir, sourcePath, outputPath, calls, runCommand });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("renders, probes, validates and atomically publishes a new rendition", async () => {
  await fixture(async ({ sourcePath, outputPath, calls, runCommand }) => {
    const sourceBefore = await readFile(sourcePath);
    const result = await renderVideoRendition({
      sourcePath, outputPath, profileId: "tiktok_vertical",
      focalPoint: { x: 0.5, y: 0.5, confidence: 0.95 },
      ffmpegPath: "ffmpeg-test", ffprobePath: "ffprobe-test", runCommand,
    });
    assert.equal(result.status, "rendered_and_validated");
    assert.equal(result.width, 1080);
    assert.equal(result.height, 1920);
    assert.equal(result.hasAudio, true);
    assert.equal(result.sourceMutation, "forbidden");
    assert.equal(calls.filter(call => call.command === "ffmpeg-test").length, 1);
    assert.ok(calls.find(call => call.command === "ffmpeg-test").args.includes("-vf"));
    assert.deepEqual(await readFile(sourcePath), sourceBefore);
    assert.equal((await readFile(outputPath)).toString(), "synthetic-rendered-video-bytes");
  });
});

test("rejects output path equal to source path", async () => {
  await fixture(async ({ sourcePath, runCommand }) => {
    await assert.rejects(renderVideoRendition({
      sourcePath, outputPath: sourcePath, profileId: "tiktok_vertical",
      ffmpegPath: "ffmpeg-test", ffprobePath: "ffprobe-test", runCommand,
    }), /source_output_must_differ/);
  });
});

test("rejects unsupported profile and non-MP4 output", async () => {
  await fixture(async ({ sourcePath, outputPath, runCommand }) => {
    await assert.rejects(renderVideoRendition({
      sourcePath, outputPath, profileId: "unknown",
      ffmpegPath: "ffmpeg-test", ffprobePath: "ffprobe-test", runCommand,
    }), /unsupported_target/);
    await assert.rejects(renderVideoRendition({
      sourcePath, outputPath: outputPath.replace(".mp4", ".mov"),
      profileId: "tiktok_vertical",
      ffmpegPath: "ffmpeg-test", ffprobePath: "ffprobe-test", runCommand,
    }), /output_must_be_mp4/);
  });
});

test("does not publish output when ffmpeg execution fails", async () => {
  await fixture(async ({ sourcePath, outputPath, runCommand }) => {
    const failingRunner = async (command, args, options) => {
      if (command === "ffmpeg-test") throw new Error("media_process_failed");
      return runCommand(command, args, options);
    };
    await assert.rejects(renderVideoRendition({
      sourcePath, outputPath, profileId: "tiktok_vertical",
      ffmpegPath: "ffmpeg-test", ffprobePath: "ffprobe-test", runCommand: failingRunner,
    }), /media_process_failed/);
  });
});

test("rejects a render with incorrect output dimensions", async () => {
  await fixture(async ({ sourcePath, outputPath, runCommand }) => {
    const wrongSizeRunner = async (command, args, options) => {
      if (command === "ffprobe-test" && args.at(-1).includes(".partial-")) {
        return { stdout: JSON.stringify({
          format: { duration: "12.5" },
          streams: [{ codec_type: "video", width: 720, height: 1280 }, { codec_type: "audio" }],
        }) };
      }
      return runCommand(command, args, options);
    };
    await assert.rejects(renderVideoRendition({
      sourcePath, outputPath, profileId: "tiktok_vertical",
      ffmpegPath: "ffmpeg-test", ffprobePath: "ffprobe-test", runCommand: wrongSizeRunner,
    }), /render_dimensions_mismatch/);
  });
});

test("rejects sources without audio for current social rendition profiles", async () => {
  await fixture(async ({ sourcePath, outputPath, runCommand }) => {
    const silentRunner = async (command, args, options) => {
      if (command === "ffprobe-test") {
        return { stdout: JSON.stringify({
          format: { duration: "12.5" },
          streams: [{ codec_type: "video", width: 1920, height: 1080 }],
        }) };
      }
      return runCommand(command, args, options);
    };
    await assert.rejects(renderVideoRendition({
      sourcePath, outputPath, profileId: "tiktok_vertical",
      ffmpegPath: "ffmpeg-test", ffprobePath: "ffprobe-test", runCommand: silentRunner,
    }), /source_audio_required/);
  });
});
